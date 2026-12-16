import mongoose from 'mongoose';

const HEX = /^#[0-9a-fA-F]{6}$/;

const annotationSchema = new mongoose.Schema(
  {
    label: { type: String, required: true, trim: true, maxlength: 80 },
    position: {
      type: [Number],
      required: true,
      validate: { validator: (v) => v.length === 3, message: 'position must be [x, y, z]' },
    },
  },
  { _id: false },
);

const viewerSettingSchema = new mongoose.Schema(
  {
    owner: { type: String, required: true },
    backgroundColor: { type: String, required: true, match: HEX },
    wireframe: { type: Boolean, required: true },
    // Required by the brief: when this configuration was saved.
    timestamp: { type: Date, default: Date.now },
    // Bonus fields
    environment: { type: Boolean, default: false },
    tintColor: { type: String, default: null, match: HEX },
    annotations: { type: [annotationSchema], default: [] },
    // Which model the configuration was saved against
    modelUrl: { type: String, default: null, maxlength: 500 },
    modelName: { type: String, default: null, maxlength: 200 },
  },
  { timestamps: true, versionKey: false },
);

viewerSettingSchema.index({ owner: 1, timestamp: -1 });

export const ViewerSetting = mongoose.model('ViewerSetting', viewerSettingSchema);
