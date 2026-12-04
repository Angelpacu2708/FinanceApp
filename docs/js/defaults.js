// Valores iniciales vacíos: este archivo se publica en internet.
// Tus cifras se meten desde Ajustes o importando una copia de seguridad (.json).

export const DEFAULT_STATE = {
  version: 1,
  settings: {
    income: [
      { id: 'sueldo', name: 'Sueldo neto mensual', amount: 0 },
      { id: 'otros-ingresos', name: 'Otros ingresos', amount: 0 },
    ],
    // Gastos fijos (se cuentan solos cada mes)
    fixed: [
      { id: 'alquiler', name: 'Alquiler / hipoteca', amount: 0 },
      { id: 'luz', name: 'Luz', amount: 0 },
      { id: 'agua', name: 'Agua', amount: 0 },
      { id: 'gas', name: 'Gas', amount: 0 },
      { id: 'internet', name: 'Internet y móvil', amount: 0 },
      { id: 'seguro-coche', name: 'Seguro del coche (anual / 12)', amount: 0 },
      { id: 'transporte', name: 'Transporte público (abono)', amount: 0 },
      { id: 'deporte', name: 'Deporte', amount: 0 },
      { id: 'prestamos', name: 'Préstamos / tarjetas', amount: 0 },
      { id: 'otros-fijos', name: 'Otros gastos fijos', amount: 0 },
    ],
    // Gastos variables = sobres con límite mensual
    categories: [
      { id: 'ocio', name: 'Ocio y comidas fuera', emoji: '🍽️', limit: 0,
        tags: ['Cena', 'Comida fuera', 'Fiesta', 'Copas', 'Planes'] },
      { id: 'super', name: 'Supermercado', emoji: '🛒', limit: 0, tags: [] },
      { id: 'gasolina', name: 'Gasolina', emoji: '⛽', limit: 0, tags: [] },
      { id: 'coche', name: 'Imprevistos y coche', emoji: '🔧', limit: 0,
        tags: ['Ruedas', 'Revisión', 'Ropa'] },
      { id: 'desayunos', name: 'Desayunos oficina', emoji: '☕', limit: 0, tags: [] },
      { id: 'otros', name: 'Otros', emoji: '📦', limit: 0, tags: [] },
    ],
    // % del dinero restante
    reparto: [
      { id: 'emergencia', name: 'Fondo de emergencia', pct: 0.55 },
      { id: 'vacaciones', name: 'Hucha de vacaciones', pct: 0.10 },
      { id: 'inversion', name: 'Inversión a largo plazo', pct: 0.35 },
      { id: 'ocio-extra', name: 'Ocio extra', pct: 0 },
    ],
    pagas: {
      importe: 0,
      numero: 2,
      reparto: [
        { id: 'coche', name: 'Gastos anuales del coche', pct: 0.20 },
        { id: 'emergencia', name: 'Fondo de emergencia', pct: 0.45 },
        { id: 'vacaciones', name: 'Vacaciones', pct: 0.20 },
        { id: 'regalos', name: 'Regalos', pct: 0.15 },
      ],
    },
    fondoMeses: 6,
    saldos: [
      { id: 'emergencia', name: 'Fondo de emergencia', amount: 0 },
      { id: 'inversion', name: 'Cartera indexada', amount: 0 },
      { id: 'vacaciones', name: 'Hucha de vacaciones', amount: 0 },
      { id: 'coche', name: 'Apartado gastos del coche', amount: 0 },
    ],
    rentabilidad: { conservadora: 0.02, largoPlazo: 0.05 },
  },
  movements: [],
};
