/** The baked rooms on both sides of the rift, made by verktoy/studiorom/. */
import studiobilde from '@/assets/rift/studio.webp?url';
import studionett from '@/assets/rift/studio.bin?url';
import verkstedbilde from '@/assets/rift/verksted.webp?url';
import verkstednett from '@/assets/rift/verksted.bin?url';

export const ROMFILER = {
  print: [verkstednett, verkstedbilde],
  studio: [studionett, studiobilde],
} as const;
