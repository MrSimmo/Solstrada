import * as THREE from 'three/webgpu';
import { CarLibrary, Car } from './cars/model.js';
export async function carView(dev, name, paint) {
  const lib = new CarLibrary(dev.gfx.tier); await lib.load(); const car = new Car(lib, name, { player: ['vela', 'kestrel', 'magna'].includes(name), paint }); dev.scene.add(car.group); dev.car = car; dev.lib = lib; return car;
}
