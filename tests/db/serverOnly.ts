import Module from "node:module";

/* Lets a unit test import a "server-only" module outside Next, which resolves that package itself. */

type Resolve = (request: string, ...rest: unknown[]) => string;
const loader = Module as unknown as { _resolveFilename: Resolve };
const resolve = loader._resolveFilename;
loader._resolveFilename = (request, ...rest) =>
  resolve(request === "server-only" ? "next/dist/compiled/server-only/empty.js" : request, ...rest);
