import type { Mutation } from './types.ts';

export const MUTATIONS: Record<string, Mutation> = {
  partially_chocolate: {
    id: 'partially_chocolate',
    name: 'Partially Chocolate',
    activeName: 'Chocolate Splash',
    passiveName: 'Fire Weakness',
    visualTag: 'chocolate',
  },
  fire_touched: {
    id: 'fire_touched',
    name: 'Fire-Touched',
    activeName: 'Flame Burst',
    passiveName: 'Burn Resist',
    visualTag: 'fire',
  },
  extra_arm: {
    id: 'extra_arm',
    name: 'Extra Arm',
    activeName: 'Triple Strike',
    passiveName: 'Faster Swaps',
    visualTag: 'arm',
  },
  crystal_arm: {
    id: 'crystal_arm',
    name: 'Crystal Arm',
    activeName: 'Crystal Slam',
    passiveName: '+Armor',
    visualTag: 'crystal',
  },
  rabbit_legs: {
    id: 'rabbit_legs',
    name: 'Rabbit Legs',
    activeName: '—',
    passiveName: 'High Jump',
    visualTag: 'rabbit',
  },
  storm_sight: {
    id: 'storm_sight',
    name: 'Storm Sight',
    activeName: 'Boba Thunder',
    passiveName: '+Perception bursts',
    visualTag: 'storm',
  },
  bubble_veil: {
    id: 'bubble_veil',
    name: 'Bubble Veil',
    activeName: 'Tapioca Shield',
    passiveName: '+Charm shimmer',
    visualTag: 'bubble',
  },
};

export const DEFAULT_STARTING_MUTATIONS = ['crystal_arm', 'fire_touched', 'rabbit_legs'];