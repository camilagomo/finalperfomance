import { sleep } from 'k6';
import { THINK_TIME_MIN, THINK_TIME_MAX } from '../config/env.js';

// Think time: simula a pausa de um usuário real entre uma ação e outra.
export function pensar() {
  sleep(THINK_TIME_MIN + Math.random() * (THINK_TIME_MAX - THINK_TIME_MIN));
}
