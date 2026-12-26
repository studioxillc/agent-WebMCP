# @studioxi/webmcp-adapter-nest

NestJS server adapter for **WebMCP** (Web Model Context Protocol).

## Installation

```bash
npm install @studioxi/webmcp @studioxi/webmcp-adapter-nest @nestjs/common
```

## Usage

```ts
import { WebMCPAdapter } from '@studioxi/webmcp-adapter-nest';

const adapter = new WebMCPNestAdapter();
await adapter.start();
```
