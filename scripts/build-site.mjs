import { buildSite } from '../src/site-build.mjs';
console.log(JSON.stringify(await buildSite(), null, 2));
