import { Injectable } from '@nestjs/common';
import axios from 'axios';

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const TIMEOUT_MS = 10_000;

// Google's token endpoint, the app's only call to Google. Apart, so that the
// tests can answer in its place.
@Injectable()
export class GoogleOauthClient {
  // The ID token for the code of a sign-in.
  public async exchange(params: {
    code: string;
    clientId: string;
    clientSecret: string;
    redirectUri: string;
  }): Promise<string> {
    const { data } = await axios.post<{ id_token: string }>(
      TOKEN_URL,
      new URLSearchParams({
        code: params.code,
        client_id: params.clientId,
        client_secret: params.clientSecret,
        redirect_uri: params.redirectUri,
        grant_type: 'authorization_code',
      }),
      { timeout: TIMEOUT_MS },
    );

    return data.id_token;
  }
}
