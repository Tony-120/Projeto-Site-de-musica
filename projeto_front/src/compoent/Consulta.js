import React, { useState, useEffect, useMemo, useRef } from 'react';
import { GoogleMap, useJsApiLoader, Marker } from '@react-google-maps/api';
import 'bootstrap/dist/css/bootstrap.min.css';
import './Consulta.css';
import EscolaList from './EscolaList';
import Copyright from './Copyright';
import { QUERY_API, STUDENT_API, request } from '../config/api';

const DEFAULT_CENTER={lat:-23.5505,lng:-46.6333};
const REFRESH_MS=30000;
function distance(a,b){
  if(!a||!b)return null;
  const rad=x=>x*Math.PI/180;
  const dlat=rad(b.lat-a.lat),dlng=rad(b.lng-a.lng);
  const v=Math.sin(dlat/2)**2+Math.cos(rad(a.lat))*Math.cos(rad(b.lat))*Math.sin(dlng/2)**2;
  return 6371*2*Math.asin(Math.sqrt(Math.min(1,v)));
}
function MapsPanel({escolas,location,onCoordinates,apiKey}){
  const {isLoaded,loadError}=useJsApiLoader({id:'google-map-script',googleMapsApiKey:apiKey});
  const [positions,setPositions]=useState([]);
  useEffect(()=>{
    if(!isLoaded)return undefined;
    let cancelled=false;
    const geocoder=new window.google.maps.Geocoder();
    async function geocode(){
      const found=[];
      // Constrain quota usage and isolate an invalid address.
      for(const school of escolas.slice(0,50)){
        if(cancelled)return;
        try{
          const result=await geocoder.geocode({address:school.endereco+', '+school.cep+', Brasil',region:'BR'});
          const loc=result.results[0]?.geometry.location;
          if(loc)found.push({...school,position:{lat:loc.lat(),lng:loc.lng()}});
        }catch{/* list remains available even if one address cannot be resolved */}
      }
      if(!cancelled){setPositions(found);onCoordinates(found);}
    }
    geocode();
    return ()=>{cancelled=true;};
  },[isLoaded,escolas,onCoordinates]);
  if(loadError)return <p role="alert">Não foi possível carregar o mapa. A lista permanece disponível.</p>;
  if(!isLoaded)return <p>Carregando mapa…</p>;
  return (
    <>
      <GoogleMap mapContainerStyle={{width:'100%',height:'580px'}} center={location||DEFAULT_CENTER} zoom={location?13:11}>
        {positions.map(s=><Marker key={s.id} position={s.position} title={s.razaosocial}/>)}
      </GoogleMap>
      {escolas.length>50&&<p>Mapa limitado a 50 escolas por consulta para controlar as chamadas de geocodificação.</p>}
      {positions.length<Math.min(escolas.length,50)&&<p>Alguns endereços ainda não foram localizados. Consulte a lista.</p>}
    </>
  );
}
export default function Consulta(){
  const [schools,setSchools]=useState([]);
  const [coords,setCoords]=useState([]);
  const [location,setLocation]=useState(null);
  const [user,setUser]=useState(null);
  const [error,setError]=useState('');
  const [schoolsError,setSchoolsError]=useState('');
  const [loading,setLoading]=useState(true);
  const refreshRef=useRef(()=>{});
  const apiKey=process.env.REACT_APP_GOOGLE_MAPS_KEY;
  const [locError,setLocError]=useState('');
  useEffect(()=>{
    let cancelled=false, active=false;
    const controller=new AbortController();
    async function refreshSchools(){
      if(cancelled||active)return;
      active=true;setLoading(true);
      try{
        const data=await request(QUERY_API+'/escola',{signal:controller.signal});
        if(!Array.isArray(data))throw new Error('Resposta inválida.');
        if(!cancelled){
          // Retain the array reference on identical responses: the Maps SDK
          // must not re-geocode unchanged addresses at each refresh.
          setSchools(previous=>JSON.stringify(previous)===JSON.stringify(data)?previous:data);
          setSchoolsError('');
        }
      }catch{if(!cancelled)setSchoolsError('Não foi possível atualizar as escolas. A última lista fica disponível.');}
      finally{active=false;if(!cancelled)setLoading(false);}
    }
    refreshRef.current=refreshSchools;
    refreshSchools();
    const timer=setInterval(()=>{
      if(document.visibilityState!=='hidden')refreshSchools();
    },REFRESH_MS);
    request(STUDENT_API+'/sessao',{signal:controller.signal,credentials:'include'}).then(data=>{if(!cancelled)setUser(data);}).catch(()=>{});
    return ()=>{
      cancelled=true;clearInterval(timer);controller.abort();
      refreshRef.current=()=>{};
    };
  },[]);
  const sorted=useMemo(()=>{
    const byId=new Map(coords.map(s=>[s.id,s.position]));
    return schools.map(s=>({...s,distance:distance(location,byId.get(s.id))}))
      .sort((a,b)=>(a.distance??Infinity)-(b.distance??Infinity));
  },[schools,coords,location]);
  function useLocation(){
    setLocError('');
    if(!navigator.geolocation)return setLocError('Localização não disponível neste navegador.');
    navigator.geolocation.getCurrentPosition(p=>setLocation({lat:p.coords.latitude,lng:p.coords.longitude}),
      ()=>setLocError('Não foi possível obter a localização.'),{enableHighAccuracy:false,timeout:10000});
  }
  async function logout(){
    try{await request(STUDENT_API+'/logout',{body:{},credentials:'include'});setUser(null);}
    catch{setError('Não foi possível encerrar a sessão. Tente novamente.');}
  }
  return (
    <><div className="container py-4">
      {user&&<div className="d-flex justify-content-between align-items-center mb-3"><span>Olá, {user.nome}</span><button className="btn btn-outline-dark" onClick={logout}>Sair</button></div>}
      <h2>Buscar escolas</h2>
      {error&&<p role="alert">{error}</p>}
      {schoolsError&&<p role="alert">{schoolsError}</p>}
      <div className="row">
        <div className="col-md-6">
          <button className="btn btn-dark mb-3" type="button" onClick={useLocation}>Usar minha localização atual</button>
          {locError&&<p role="alert">{locError}</p>}
          <button type="button" className="btn btn-outline-dark mb-3 ms-2" onClick={()=>refreshRef.current()} disabled={loading}>{loading?'Atualizando…':'Atualizar escolas'}</button>
          <EscolaList escolas={sorted}/>
        </div>
        <div className="col-md-6">
          {apiKey?<MapsPanel escolas={schools} location={location} onCoordinates={setCoords} apiKey={apiKey}/>:<p>Mapa não configurado. A lista de escolas está disponível.</p>}
        </div>
      </div>
    </div><Copyright/></>
  );
}
