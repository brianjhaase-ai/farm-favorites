import { resizePlan } from '../imagePlan';

describe('resizePlan', () => {
  it('shrinks the longer side and leaves small photos alone', () => {
    expect(resizePlan(4000, 3000, 1568)).toEqual({ width: 1568 });
    expect(resizePlan(3000, 4000, 1568)).toEqual({ height: 1568 });
    expect(resizePlan(1200, 900, 1568)).toBeNull();
    expect(resizePlan(0, 0, 1568)).toBeNull();
  });
});
