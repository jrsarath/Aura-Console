import 'reflect-metadata';
import fs from 'node:fs';
import path from 'node:path';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule, type OpenAPIObject } from '@nestjs/swagger';
import { AppModule } from '@/app.module';

function filterByPrefix(doc: OpenAPIObject, prefix: string): OpenAPIObject {
  const paths: OpenAPIObject['paths'] = {};
  for (const [route, item] of Object.entries(doc.paths ?? {})) {
    if (route === prefix || route.startsWith(`${prefix}/`)) {
      paths[route] = item;
    }
  }
  return {
    ...doc,
    openapi: '3.1.0',
    paths,
  };
}

async function generate(): Promise<void> {
  process.env.NODE_ENV = 'test';
  const app = await NestFactory.create(AppModule, { logger: false });
  await app.init();

  try {
    const outDir = path.resolve(process.cwd(), 'openapi');
    fs.mkdirSync(outDir, { recursive: true });

    const baseConfig = new DocumentBuilder()
      .setTitle('Aura Console API')
      .setVersion('3.0.0')
      .setDescription('Build-time OpenAPI specification (never served over HTTP).')
      .build();

    const fullDoc = SwaggerModule.createDocument(app, baseConfig);

    const surfaces = [
      { file: 'admin.json', title: 'Aura Console — Admin API', prefix: '/api/admin' },
      { file: 'agent.json', title: 'Aura Console — Manufacturing Agent API', prefix: '/api/agent' },
      { file: 'device.json', title: 'Aura Console — Device API', prefix: '/aura' },
    ] as const;

    for (const surface of surfaces) {
      const filtered = filterByPrefix(fullDoc, surface.prefix);
      filtered.info = { ...filtered.info, title: surface.title };
      fs.writeFileSync(path.join(outDir, surface.file), `${JSON.stringify(filtered, null, 2)}\n`, 'utf8');
    }

    process.stdout.write(`Generated OpenAPI 3.1 documents in ${outDir}\n`);
  } finally {
    await app.close();
  }
}

void generate();
