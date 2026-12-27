// Opiniones de la portada. Solo personas reales que dieron permiso por escrito para publicar su nombre y su frase.
// Mientras la lista esté vacía, la portada no muestra la sección. No cargar ejemplos ni frases inventadas.
export type Testimonial = { quote: string; name: string; detail: string };
export const TESTIMONIALS: Testimonial[] = [];
