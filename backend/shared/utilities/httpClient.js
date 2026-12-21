import axios from 'axios';
import { env } from '../configuration/env.js';
import { INTERNAL_HEADERS } from '../configuration/constants.js';

export const createInternalClient = (baseURL) =>
  axios.create({
    baseURL,
    timeout: 8000,
    headers: {
      'Content-Type': 'application/json',
      [INTERNAL_HEADERS.SECRET]: env.internalServiceSecret,
    },
  });

export const authClient = createInternalClient(env.services.auth);
export const userClient = createInternalClient(env.services.user);
export const conversationClient = createInternalClient(env.services.conversation);
export const messageClient = createInternalClient(env.services.message);
