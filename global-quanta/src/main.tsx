import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { getMarketGateway } from './config/marketGateway';
import { installGatewayResilience } from './services/gatewayResilience';
import { watchNewVersion } from './services/newVersion';
import NewVersionBar from './components/shared/NewVersionBar';
import './styles/tailwind.css';
import './styles/tokens.css';
import './styles/quanta-ui.css';
import './styles/App.css';

// Chịu lỗi Gateway: bản lưu cuối khi máy chủ dữ liệu gián đoạn (không thêm request lúc bình thường).
const gateway = getMarketGateway();
if (gateway.enabled) installGatewayResilience(gateway.baseUrl);

// T-267: thẻ mở từ trước khi triển khai -> tự tải lại khi thiếu tệp, hoặc hiện thanh nhắc.
const versions = watchNewVersion();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
    <NewVersionBar watcher={versions} />
  </React.StrictMode>
);