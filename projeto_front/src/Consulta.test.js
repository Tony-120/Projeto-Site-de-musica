import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import Consulta from './compoent/Consulta';

jest.mock('@react-google-maps/api',()=>({
  useJsApiLoader:()=>({isLoaded:true}),
  GoogleMap:({children})=><div data-testid="map">{children}</div>,
  Marker:({title})=><span data-testid="marker">{title}</span>
}));
const school={id:'mock-1',razaosocial:'Escola fictícia A',endereco:'Rua de laboratório',cep:'01000000'};
const added={id:'mock-2',razaosocial:'Escola fictícia B',endereco:'Rua de exemplo',cep:'02000000'};
test('query refresh updates approved schools without re-geocoding unchanged responses',async()=>{
  const oldFetch=global.fetch, oldGoogle=window.google, oldKey=process.env.REACT_APP_GOOGLE_MAPS_KEY;
  const geocode=jest.fn().mockResolvedValue({results:[{geometry:{location:{lat:()=>-23.5,lng:()=>-46.6}}}]});
  let schools=[school];
  process.env.REACT_APP_GOOGLE_MAPS_KEY='mock-browser-key-not-real';
  window.google={maps:{Geocoder:function(){this.geocode=geocode;}}};
  global.fetch=jest.fn(async url=>url.endsWith('/sessao')?
    {ok:false,json:async()=>({error:'Sessão inválida.'})}:
    {ok:true,json:async()=>schools.map(s=>({...s}))});
  try{
    render(<Consulta/>);
    await waitFor(()=>expect(screen.getAllByTestId('marker')).toHaveLength(1));
    expect(geocode).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button',{name:'Atualizar escolas'}));
    await waitFor(()=>expect(global.fetch.mock.calls.filter(([url])=>url.endsWith('/escola'))).toHaveLength(2));
    await waitFor(()=>expect(screen.getByRole('button',{name:'Atualizar escolas'})).toBeEnabled());
    expect(geocode).toHaveBeenCalledTimes(1);
    schools=[school,added];
    fireEvent.click(screen.getByRole('button',{name:'Atualizar escolas'}));
    await waitFor(()=>expect(screen.getAllByTestId('marker')).toHaveLength(2));
    expect(screen.getByText(added.razaosocial,{selector:'strong'})).toBeInTheDocument();
  }finally{
    global.fetch=oldFetch;window.google=oldGoogle;
    if(oldKey===undefined)delete process.env.REACT_APP_GOOGLE_MAPS_KEY;
    else process.env.REACT_APP_GOOGLE_MAPS_KEY=oldKey;
  }
});
test('the list remains useful without a Maps key and survives query failure',async()=>{
  const oldFetch=global.fetch, oldKey=process.env.REACT_APP_GOOGLE_MAPS_KEY;
  delete process.env.REACT_APP_GOOGLE_MAPS_KEY;
  let failed=false;
  global.fetch=jest.fn(async url=>url.endsWith('/sessao')||failed?
    {ok:false,json:async()=>({error:'Unavailable'})}:
    {ok:true,json:async()=>[school]});
  try{
    render(<Consulta/>);
    await screen.findByText(school.razaosocial);
    expect(screen.getByText(/Mapa não configurado/)).toBeInTheDocument();
    failed=true;
    fireEvent.click(screen.getByRole('button',{name:'Atualizar escolas'}));
    await screen.findByRole('alert');
    expect(screen.getByText(school.razaosocial)).toBeInTheDocument();
  }finally{
    global.fetch=oldFetch;
    if(oldKey!==undefined)process.env.REACT_APP_GOOGLE_MAPS_KEY=oldKey;
  }
});
