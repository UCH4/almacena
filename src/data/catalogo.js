// Base precargada: productos habituales de un supermercado argentino. Sin precios, porque envejecen.
// Formato: categoría → [unidad, nombres].
const BASE = {
  "lácteos": ["unidades", [
    "Leche entera 1L", "Leche descremada 1L", "Leche chocolatada 1L", "Leche en polvo 800g", "Yogur natural",
    "Yogur bebible 1L", "Yogur firme", "Queso cremoso", "Queso port salut", "Queso rallado",
    "Queso en barra", "Queso crema", "Muzzarella", "Ricota", "Manteca 200g",
    "Margarina", "Crema de leche", "Dulce de leche 400g", "Postre de vainilla", "Flan",
  ]],
  "carnes": ["kg", [
    "Carne picada", "Milanesas de ternera", "Milanesas de pollo", "Pollo entero", "Pechuga de pollo",
    "Pata y muslo", "Asado", "Vacío", "Bife de chorizo", "Nalga",
    "Cuadril", "Roast beef", "Osobuco", "Bondiola", "Carré de cerdo",
    "Costillitas de cerdo", "Chorizo", "Morcilla", "Hamburguesas", "Medallones de carne",
    "Salchichas", "Merluza", "Jamón cocido", "Jamón crudo", "Salame",
    "Paleta", "Mortadela", "Panceta",
  ]],
  "verduras": ["kg", [
    "Papa", "Batata", "Cebolla", "Zanahoria", "Tomate",
    "Lechuga", "Zapallo", "Zapallitos", "Calabaza", "Morrón",
    "Berenjena", "Acelga", "Espinaca", "Brócoli", "Repollo",
    "Choclo", "Ajo", "Perejil", "Pepino", "Remolacha",
    "Rúcula", "Champiñones", "Palta", "Banana", "Manzana",
    "Naranja", "Mandarina", "Limón", "Pera", "Uva",
    "Frutilla", "Durazno", "Sandía", "Melón", "Kiwi",
    "Ananá",
  ]],
  "despensa": ["unidades", [
    "Arroz largo fino 1kg", "Arroz parboil 1kg", "Fideos spaghetti 500g", "Fideos tallarines 500g", "Fideos mostachol 500g",
    "Fideos codito 500g", "Ravioles", "Ñoquis", "Sorrentinos", "Harina 0000 1kg",
    "Harina leudante 1kg", "Polenta", "Avena", "Pan rallado", "Pan lactal",
    "Pan francés", "Rapiditas", "Galletitas dulces", "Galletitas de agua", "Tostadas",
    "Facturas", "Tapas de empanada", "Tapa de tarta", "Aceite girasol 1.5L", "Aceite de oliva 500ml",
    "Vinagre", "Sal fina 500g", "Azúcar 1kg", "Edulcorante", "Miel",
    "Mermelada", "Yerba mate 1kg", "Café molido 250g", "Café instantáneo", "Té en saquitos",
    "Mate cocido", "Cacao en polvo", "Puré de tomate", "Tomate perita lata", "Salsa filetto",
    "Mayonesa", "Ketchup", "Mostaza", "Salsa golf", "Atún en lata",
    "Caballa en lata", "Arvejas lata", "Choclo lata", "Lentejas", "Garbanzos",
    "Porotos", "Huevos x12", "Caldo en cubos", "Sopa instantánea", "Puré instantáneo",
    "Orégano", "Pimienta", "Ají molido", "Levadura", "Gelatina",
    "Alfajor", "Chocolate", "Papas fritas", "Maní", "Cereal",
    "Barrita de cereal", "Aceitunas", "Helado", "Proteína whey", "Alimento para perro",
    "Alimento para gato",
  ]],
  "bebidas": ["unidades", [
    "Agua mineral 2L", "Agua con gas 2L", "Agua saborizada 1.5L", "Soda 2L", "Gaseosa cola 2.25L",
    "Gaseosa lima limón 2.25L", "Gaseosa naranja 2.25L", "Tónica 1.5L", "Jugo en polvo", "Jugo de naranja 1L",
    "Cerveza rubia 1L", "Cerveza lata 473ml", "Vino malbec 750ml", "Vino blanco 750ml", "Fernet 750ml",
    "Aperitivo", "Sidra", "Energizante",
  ]],
  "limpieza": ["unidades", [
    "Detergente 500ml", "Lavandina 1L", "Jabón en polvo", "Jabón líquido para ropa 3L", "Suavizante",
    "Limpiador de pisos", "Limpiavidrios", "Limpiador en crema", "Desengrasante", "Desinfectante aerosol",
    "Esponja", "Trapo de piso", "Bolsas de residuos", "Rollo de cocina x3", "Servilletas",
    "Papel aluminio", "Film", "Insecticida", "Fósforos", "Lustramuebles",
    "Guantes de goma", "Escoba",
  ]],
  "perfumería": ["unidades", [
    "Papel higiénico x4", "Shampoo", "Acondicionador", "Jabón de tocador", "Jabón líquido de manos",
    "Pasta dental", "Cepillo de dientes", "Enjuague bucal", "Hilo dental", "Desodorante",
    "Crema corporal", "Protector solar", "Máquina de afeitar", "Espuma de afeitar", "Toallitas femeninas",
    "Tampones", "Protectores diarios", "Pañales", "Toallitas húmedas", "Algodón",
    "Hisopos", "Alcohol en gel", "Repelente", "Curitas",
  ]],
};

export const CATEGORIAS = Object.keys(BASE);

export const CATALOGO = Object.entries(BASE).flatMap(([cat, [unit, nombres]]) =>
  nombres.map(nombre => ({ nombre, cat, unit }))
);
