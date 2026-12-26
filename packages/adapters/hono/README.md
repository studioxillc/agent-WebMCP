# @studioxi/webmcp-adapter-hono

Hono framework route handler adapter for **WebMCP** (Web Model Context Protocol).

## Installation

```bash
bun add @studioxi/webmcp @studioxi/webmcp-adapter-hono hono
```

## Usage

```ts
import { Hono } from 'hono';
import { WebStandardHttpTransport } from '@studioxi/webmcp';
import { createHonoWebMCPHandler } from '@studioxi/webmcp-adapter-hono';

const transport = new WebStandardHttpTransport();
await transport.connect();

const app = new Hono();
app.post('/api/webmcp', createHonoWebMCPHandler(transport));

export default app;
```
