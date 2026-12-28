import mongoose from 'mongoose';

interface ICounter {
  _id: string;
  seq: number;
}

interface ICounterModel extends mongoose.Model<ICounter> {
  getNextSequence(counterName: string, startAt?: number): Promise<number>;
}

const CounterSchema = new mongoose.Schema({
  _id: { type: String, required: true },   // e.g. 'verificationId' or 'receiptNumber'
  seq: { type: Number, default: 0 }
});

/**
 * Atomically increments a named counter and returns the new value.
 * If the counter doesn't exist it is created starting from `startAt`.
 */
CounterSchema.statics.getNextSequence = async function (
  counterName: string,
  startAt: number = 10001
): Promise<number> {
  const counter = await this.findByIdAndUpdate(
    counterName,
    { $inc: { seq: 1 } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );

  // First time: if seq is 1 (just created), reset to startAt
  if (counter.seq === 1) {
    counter.seq = startAt;
    await counter.save();
  }

  return counter.seq;
};

const Counter: ICounterModel =
  (mongoose.models.Counter as any) || mongoose.model<ICounter, ICounterModel>('Counter', CounterSchema, 'counters');

export default Counter;
