import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import EscolaList from './compoent/EscolaList';
import Login from './compoent/Login';

test('renders approved school metadata as text without HTML interpretation',()=>{
  render(<EscolaList escolas={[{id:'test',razaosocial:'<img src=x onerror=alert(1)>',endereco:'Rua de teste',cep:'01000000',distance:2.3}]}/>);
  expect(screen.getByText('<img src=x onerror=alert(1)>')).toBeInTheDocument();
  expect(document.querySelector('img')).toBeNull();
  expect(screen.getByText(/2.3 km/)).toBeInTheDocument();
});
test('login sends credentials only to the server and shows rejection',async()=>{
  const original=global.fetch;
  global.fetch=jest.fn().mockResolvedValue({ok:false,json:async()=>({error:'Credenciais inválidas.'})});
  try {
    render(<Login/>);
    fireEvent.change(screen.getByLabelText('E-mail'),{target:{value:'lab@example.test'}});
    fireEvent.change(screen.getByLabelText('Senha'),{target:{value:'test password'}});
    fireEvent.click(screen.getByRole('button',{name:'Entrar'}));
    await waitFor(()=>expect(screen.getByRole('alert')).toHaveTextContent('Credenciais inválidas.'));
    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(global.fetch.mock.calls[0][0]).toMatch(/\/login$/);
    expect(global.fetch.mock.calls[0][1].method).toBe('POST');
    expect(global.fetch.mock.calls[0][1].credentials).toBe('include');
    expect(JSON.parse(global.fetch.mock.calls[0][1].body)).toEqual({email:'lab@example.test',senha:'test password'});
  }finally{global.fetch=original;}
});
