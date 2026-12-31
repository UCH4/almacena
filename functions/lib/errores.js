/** Error con código HTTP y mensaje apto para mostrar a la persona usuaria. */
export class ErrorHttp extends Error {
  constructor(status, mensaje) {
    super(mensaje);
    this.status = status;
  }
}
