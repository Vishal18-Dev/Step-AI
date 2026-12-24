import { SwaggerModule } from '@nestjs/swagger';
import { createApp } from './app.js';
import { loadEnv } from './config/env.js';
import { buildOpenApiDocument } from './openapi/document.js';

const env = loadEnv();
const app = await createApp(env);
if (env.NODE_ENV === 'development') {
  SwaggerModule.setup('api/docs', app, buildOpenApiDocument(app));
}
await app.listen(env.PORT);
