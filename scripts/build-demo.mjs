import { buildDemo } from '../src/demo-build.mjs';
const built = await buildDemo();
console.log(`Built the read-only recorded walkthrough (${built.files.length} public files). No private configuration or provider payloads were included.`);
