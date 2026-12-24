import { Module } from '@nestjs/common';
import { GoogleOauthClient } from 'src/api-clients/third-party/google-oauth.client';
import SlackApiClient from 'src/api-clients/third-party/slack-api.client';

@Module({
  providers: [SlackApiClient, GoogleOauthClient],
  exports: [SlackApiClient, GoogleOauthClient],
})
export class ApiClientsModule {}
