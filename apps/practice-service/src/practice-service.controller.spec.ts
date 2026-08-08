import { Test, TestingModule } from '@nestjs/testing';
import { PracticeServiceController } from './practice-service.controller';
import { PracticeServiceService } from './practice-service.service';

describe('PracticeServiceController', () => {
  let practiceServiceController: PracticeServiceController;

  beforeEach(async () => {
    const app: TestingModule = await Test.createTestingModule({
      controllers: [PracticeServiceController],
      providers: [PracticeServiceService],
    }).compile();

    practiceServiceController = app.get<PracticeServiceController>(PracticeServiceController);
  });

  describe('root', () => {
    it('should return "Hello World!"', () => {
      expect(practiceServiceController.getHello()).toBe('Hello World!');
    });
  });
});
