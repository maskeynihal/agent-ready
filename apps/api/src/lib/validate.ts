import type { RequestHandler } from "express";
import type { ZodTypeAny } from "zod";

/** Parses req.body with the schema; the parsed value replaces req.body. */
export function validateBody(schema: ZodTypeAny): RequestHandler {
  return (req, _res, next) => {
    req.body = schema.parse(req.body);
    next();
  };
}

/** Parses req.query with the schema and stores the result on res.locals.query. */
export function validateQuery(schema: ZodTypeAny): RequestHandler {
  return (req, res, next) => {
    res.locals.query = schema.parse(req.query);
    next();
  };
}
