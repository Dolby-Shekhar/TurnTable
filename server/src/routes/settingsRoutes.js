import { Router } from 'express';
import { requireOwner } from '../middleware/owner.js';
import {
  createSetting,
  deleteSetting,
  getLatestSetting,
  getSetting,
  listSettings,
} from '../controllers/settingsController.js';

const router = Router();
router.use(requireOwner);
router.route('/').post(createSetting).get(listSettings);
router.get('/latest', getLatestSetting); // must stay above /:id
router.route('/:id').get(getSetting).delete(deleteSetting);
export default router;
