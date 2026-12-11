import { SALA } from '@boteco/shared';
import { iniciarServidor } from './servidor';

iniciarServidor(Number(process.env.PORT) || SALA.porta);
