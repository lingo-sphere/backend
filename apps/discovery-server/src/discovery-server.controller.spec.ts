import { Test, TestingModule } from '@nestjs/testing';
import { DiscoveryServerController } from './discovery-server.controller';
import { DiscoveryServerService } from './discovery-server.service';

describe('DiscoveryServerController', () => {
  let discoveryServerController: DiscoveryServerController;

  beforeEach(async () => {
    const app: TestingModule = await Test.createTestingModule({
      controllers: [DiscoveryServerController],
      providers: [DiscoveryServerService],
    }).compile();

    discoveryServerController = app.get<DiscoveryServerController>(DiscoveryServerController);
  });

  describe('root', () => {
    it('should return "Hello World!"', () => {
      expect(discoveryServerController.getHello()).toBe('Hello World!');
    });
  });
});
