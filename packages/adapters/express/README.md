# @studioxi/webmcp-adapter-express

Express.js middleware adapter for **WebMCP** (Web Model Context Protocol).

## Installation

```bash
npm install @studioxi/webmcp @studioxi/webmcp-adapter-express express
```

## Usage

```ts
import express from 'express';
import { WebStandardHttpTransport } from '@studioxi/webmcp';
import { createExpressWebMCPMiddleware } from '@studioxi/webmcp-adapter-express';

const transport = new WebStandardHttpTransport();
await transport.connect();

const app = express();
app.use(express.json());

app.use('/api/webmcp', createExpressWebMCPMiddleware(transport));

app.listen(3000);
```
