import { Global, Module } from '@nestjs/common';
import { WebAddressService } from '@common/services/web-address.service';

// For the web pages, and for what in Slack links to them.
@Global()
@Module({
  providers: [WebAddressService],
  exports: [WebAddressService],
})
export class WebAddressModule {}
