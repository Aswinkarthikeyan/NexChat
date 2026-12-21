import { createProxyMiddleware } from 'http-proxy-middleware';
import { env } from '../../shared/configuration/env.js';
import { INTERNAL_HEADERS } from '../../shared/configuration/constants.js';
import { createLogger } from '../../shared/utilities/logger.js';
import { sendError } from '../../shared/utilities/response.js';

const log = createLogger('gateway-proxy');

export const createServiceProxy = (targetUrl, serviceName) =>
  createProxyMiddleware({
    target: targetUrl,
    changeOrigin: true,
    proxyTimeout: 15000,
    timeout: 15000,
    pathRewrite: (_path, req) => req.originalUrl,
    on: {
      proxyReq: (proxyReq, req) => {
        // Forward verified gateway user identity + shared internal secret
        if (req.user?.id) {
          proxyReq.setHeader(INTERNAL_HEADERS.SECRET, env.internalServiceSecret);
          proxyReq.setHeader(INTERNAL_HEADERS.USER_ID, String(req.user.id));
          if (req.user.email) {
            proxyReq.setHeader(INTERNAL_HEADERS.USER_EMAIL, String(req.user.email));
          }
          if (req.user.name) {
            proxyReq.setHeader(INTERNAL_HEADERS.USER_NAME, String(req.user.name));
          }
        }
      },
      error: (err, req, res) => {
        log.error(`Proxy error -> ${serviceName} (${req.method} ${req.originalUrl}): ${err.message}`);
        if (res && !res.headersSent) {
          sendError(res, {
            statusCode: 502,
            message: `${serviceName} is temporarily unavailable. Please try again shortly.`,
          });
        }
      },
    },
  });
