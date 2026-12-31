# Quickstart: validación

```bash
npm install
npm test               # cálculos, lectura de tickets, push, catálogo
npm run test:reglas    # reglas de Firestore en el emulador (requiere Java 21)
npm run build && npm run preview
```

1. **Sin cuenta**: abrir la app, "Usar sin cuenta". No debe haber compras ficticias.
2. **Ticket digital**: Compras → Escanear tickets → elegir un PDF. Queda confirmado con la fecha del ticket.
3. **Varios juntos**: elegir PDF + foto + un archivo no admitido. Los dos primeros se procesan; el tercero informa error.
4. **Repetido**: subir el mismo PDF. Avisa que ya estaba.
5. **Dudoso**: un ticket cuyo total no cierra queda pendiente, con motivo, sin tocar saldos.
6. **Deshacer**: anula y devuelve el stock.
7. **Saldar**: con dos miembros y una deuda, registrar el pago deja a ambos en cero.
8. **Copia**: exportar, importar dos veces; las cantidades no cambian.

Foto con IA: requiere el Worker desplegado y sesión con Google.
