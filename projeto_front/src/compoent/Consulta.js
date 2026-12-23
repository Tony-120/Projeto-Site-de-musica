import React, { useState, useEffect } from "react";
import { GoogleMap, useJsApiLoader, Marker } from "@react-google-maps/api";
import "bootstrap/dist/css/bootstrap.min.css";
import "./Consulta.css";
import EscolaList from "./EscolaList";
import Copyright from "./Copyright";

const QUERY_API = process.env.REACT_APP_QUERY_API_URL || "http://localhost:4000";
const MAPS_KEY = process.env.REACT_APP_GOOGLE_MAPS_API_KEY || "";

const Consulta = () => {
  const [escolas, setEscolas] = useState([]);
  const [currentLocation, setCurrentLocation] = useState(null);
  const [erro, setErro] = useState("");
  const { isLoaded } = useJsApiLoader({
    id: "google-map-script",
    googleMapsApiKey: MAPS_KEY
  });

  useEffect(() => {
    let active = true;
    const fetchData = async () => {
      try {
        const response = await fetch(`${QUERY_API}/escola`, { credentials: "include" });
        if (!response.ok) throw new Error("Não foi possível consultar as escolas.");
        const data = await response.json();
        const enriched = await Promise.all(data.map(async escola => {
          if (!MAPS_KEY || !escola.endereco) return escola;
          try {
            const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(escola.endereco)}&key=${encodeURIComponent(MAPS_KEY)}`;
            const geoResponse = await fetch(url);
            const geo = await geoResponse.json();
            const location = geo.results && geo.results[0] && geo.results[0].geometry.location;
            return location ? { ...escola, latitude: location.lat, longitude: location.lng } : escola;
          } catch (_) { return escola; }
        }));
        if (active) setEscolas(enriched);
      } catch (_) {
        if (active) setErro("Não foi possível carregar a lista de escolas.");
      }
    };
    fetchData();
    return () => { active = false; };
  }, []);

  const handleUseLocation = () => {
    if (!navigator.geolocation) {
      setErro("Geolocalização não suportada pelo navegador.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      position => setCurrentLocation({ lat: position.coords.latitude, lng: position.coords.longitude }),
      () => setErro("Não foi possível obter sua localização.")
    );
  };

  const center = currentLocation || { lat: -23.5505, lng: -46.6333 };

  return (
    <div className="container">
      <div className="row">
        <div className="col-md-6 text-center">
          <h2 className="mt-1 mb-0 pb-0">Buscar Escolas<hr /></h2>
          <button className="btn btn-dark col-md-6" onClick={handleUseLocation}>Usar minha localização atual</button>
          {erro && <div className="alert alert-warning mt-3" role="alert">{erro}</div>}
          <EscolaList escolas={escolas} userLocation={currentLocation} />
        </div>
        <div className="col-md-6">
          <div className="map">
            {isLoaded && MAPS_KEY ? (
              <GoogleMap mapContainerStyle={{ width: "100%", height: "640px" }} center={center} zoom={15}>
                {escolas.map(escola => {
                  const lat = Number(escola.latitude);
                  const lng = Number(escola.longitude);
                  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
                  return <Marker key={escola.id || escola.email} position={{ lat, lng }} />;
                })}
              </GoogleMap>
            ) : <p>Configure REACT_APP_GOOGLE_MAPS_API_KEY para habilitar o mapa.</p>}
          </div>
        </div>
      </div>
      <Copyright />
    </div>
  );
};

export default Consulta;
