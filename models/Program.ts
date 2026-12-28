import mongoose from 'mongoose';

const ProgramSchema = new mongoose.Schema({
  name: { type: String, required: true },
  description: String,
  duration: String,
  fee: Number,
  image: String,
  status: { type: String, default: 'Active' },
  showOnPublic: { type: Boolean, default: true },
}, { timestamps: true });

export default mongoose.models.Program || mongoose.model('Program', ProgramSchema);
