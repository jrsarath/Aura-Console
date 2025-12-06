import App from '@/app';
import OTARoute from '@routes/ota.route';
import IndexRoute from '@routes/index.route';
import validateEnv from '@utils/validateEnv';

validateEnv();

const app = new App([new IndexRoute(), new OTARoute()]);

app.listen();
