/** Resposta de `GET /docs/architecture` (espelha backend/src/modules/docs/docs.service.ts). */
export interface ArchitectureFacts {
  backend: {
    name: string;
    version: string;
    node: string;
    dependencies: Record<string, string>;
    devDependencies: Record<string, string>;
  };
  models: {
    name: string;
    table: string;
    documentation: string | null;
    fields: {
      name: string;
      column: string;
      type: string;
      kind: "scalar" | "object" | "enum" | "unsupported";
      list: boolean;
      required: boolean;
      id: boolean;
      unique: boolean;
      hasDefault: boolean;
    }[];
  }[];
  enums: { name: string; values: string[] }[];
  modules: { key: string; actions: string[] }[];
  routes: number;
}

export interface PackageManifest {
  name: string;
  version: string;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
}

type JsonSchema = {
  type?: string | string[];
  format?: string;
  enum?: unknown[];
  default?: unknown;
  minimum?: number;
  maximum?: number;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  items?: JsonSchema;
  anyOf?: JsonSchema[];
  properties?: Record<string, JsonSchema>;
  required?: string[];
  $ref?: string;
};
export type { JsonSchema };

export interface ApiParameter {
  name: string;
  in: "path" | "query";
  required: boolean;
  schema: JsonSchema;
}

export interface ApiOperation {
  operationId: string;
  tags: string[];
  parameters: ApiParameter[];
  requestBody?: { content: { "application/json": { schema: JsonSchema } } };
  security: Record<string, string[]>[];
  responses: Record<string, { description: string }>;
  "x-permissions": string[];
  "x-service-token": boolean;
}

/** Resposta de `GET /docs/openapi` (OpenAPI 3.1). */
export interface OpenApiDocument {
  openapi: string;
  info: { title: string; version: string; description: string };
  servers: { url: string }[];
  tags: { name: string }[];
  paths: Record<string, Record<string, ApiOperation>>;
}
