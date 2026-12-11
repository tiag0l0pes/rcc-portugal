/* Exemplo de configuração Google Drive.
   1. Copia para drive-config.js (ou edita drive-config.js directamente).
   2. Em Google Cloud Console:
      - Activa a Google Drive API
      - Cria OAuth client "Web application"
      - Origins: https://<user>.github.io
      - Redirect URI: https://<user>.github.io/<repo>/oauth-callback.html
   3. Cola o Client ID abaixo. Folder ID = ID da pasta (ou cola o URL da pasta).
   Enquanto o consent screen estiver em Testing, adiciona o teu email em Test users. */
window.CIFRAS_DRIVE_CONFIG = {
  CLIENT_ID: 'YOUR_GOOGLE_OAUTH_CLIENT_ID.apps.googleusercontent.com',
  FOLDER_ID: 'YOUR_DRIVE_FOLDER_ID'
};
