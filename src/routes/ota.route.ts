import { Router } from 'express';
import OTAController from '@controllers/ota.controller';
import { Routes } from '@interfaces/routes.interface';

class OTARoute implements Routes {
  public path = '/aura';
  public router = Router();
  public controller = new OTAController();

  constructor() {
    this.initializeRoutes();
  }

  private initializeRoutes() {
    // Versions list endpoint
    this.router.get(`${this.path}/:device/versions`, this.controller.getVersions());
    // Most specific first: /aura/:device/:hardware and optional filename
    this.router.get(`${this.path}/:device/:hardware/:file?`, this.controller.getFirmware());
  }
}

export default OTARoute;
