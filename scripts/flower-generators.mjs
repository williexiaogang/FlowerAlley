import {
  createFlowerGeometry, createDaffodilGeometry, createBellflowerGeometry, createCypressVineGeometry,
} from '../src/generators.js';
import { specialFlowers } from '../src/generators-special.js';
import * as extra from '../src/generators-extra.js';

export const GENERATORS = {
  camellia: createFlowerGeometry,
  narcissus: createDaffodilGeometry,
  bellflower: createBellflowerGeometry,
  cypress: createCypressVineGeometry,
  sunflower: extra.createSunflowerGeometry,
  cherry: extra.createCherryGeometry,
  tulip: extra.createTulipGeometry,
  hydrangea: extra.createHydrangeaGeometry,
  lotus: extra.createLotusGeometry,
  lily: extra.createLilyGeometry,
  dandelion: extra.createDandelionGeometry,
  orchid: extra.createOrchidGeometry,
  spiderlily: extra.createSpiderLilyGeometry,
  ...Object.fromEntries(Object.entries(specialFlowers).map(([key, flower]) => [key, flower.generator])),
};
