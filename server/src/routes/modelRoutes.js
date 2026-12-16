import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { requireOwner } from '../middleware/owner.js';
import { uploadModel } from '../middleware/upload.js';
import { uploadModelHandler } from '../controllers/modelController.js';

const router = Router();
const uploadLimit = rateLimit({ windowMs: 60_000, limit: 10, standardHeaders: true, legacyHeaders: false });
router.post('/upload', uploadLimit, requireOwner, uploadModel, uploadModelHandler);
export default router;
