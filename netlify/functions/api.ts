import serverless from 'serverless-http';
import { createApiApp } from '../../serverApi';

const app = createApiApp();

export const handler = serverless(app, {
  binary: ['application/pdf', 'application/zip', 'application/octet-stream'],
});
