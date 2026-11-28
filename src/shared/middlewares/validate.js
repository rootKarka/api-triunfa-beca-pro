// Valida body, query y params con esquemas Zod antes de llegar al controller.
// Los datos ya validados y limpios quedan en req.valid.body / req.valid.query / req.valid.params.
// (En Express 5, req.query es de solo lectura, por eso no se sobrescribe.)
export function validate(schemas) {
  return (req, res, next) => {
    req.valid = {
      body: schemas.body ? schemas.body.parse(req.body ?? {}) : req.body,
      query: schemas.query ? schemas.query.parse(req.query) : req.query,
      params: schemas.params ? schemas.params.parse(req.params) : req.params,
    };
    next();
  };
}
