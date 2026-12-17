// Cloudflare serves the static Vite files first. Send only the cashier API to D1.
import {POST} from './route';
export default {
  async fetch(request:Request) {
    const path = new URL(request.url).pathname;
    if(path === '/api/market' && request.method==='POST') return POST(request);
    return new Response('Not found',{status:404});
  }
};
