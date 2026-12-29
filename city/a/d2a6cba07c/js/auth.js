// 계정 서버가 없는 곳(GitHub Pages)에 올리는 판에서 auth.js 자리에 들어가는 빈 껍데기.
// 로그인 창도, 서버로 보내는 코드도 없다. 도시는 이 기기에만 저장된다.
export class Auth {
  constructor() { this.user = null; this.cities = []; this.maxCities = 0; this.lastCloudSave = 0; this.noServer = true; }
  async refresh() { return null; }
  async refreshCities() {}
  async cloudSave() { return false; }
  autoCloudSave() {}
  render() {}
  open() {}
}
