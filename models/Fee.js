import mongoose from 'mongoose';

const FeeSchema = new mongoose.Schema({
  studentId:     { type: mongoose.Schema.Types.ObjectId, ref: 'Student', default: null },
  studentName:   { type: String, required: true },
  studentClass:  { type: String, required: true },
  studentSection:{ type: String, default: '' },
  amount:        { type: Number, required: true },
  month:         { type: String, required: true },
  paidDate:      { type: String, default: '' },
  paymentMethod: { type: String, required: true },
  status:        { type: String, default: 'Paid' },
  transactionId: { type: String, required: true, unique: true },
  collector:     { type: String, default: '' },
  feeType:       { type: String, default: 'Monthly Fee' }
}, { timestamps: true });

export default mongoose.models.Fee || mongoose.model('Fee', FeeSchema);
