/**
 * Mẫu Google Apps Script — gửi thư "báo cáo cuối ngày" của VPS tới Nhật ký (J9, T-027).
 * Chạy trong tài khoản Gmail của bạn. Khoá nhận chỉ GHI được vào Nhật ký, không đọc được dữ liệu.
 *
 * Cài đặt: docs/journal/README.md mục 5.
 * Thuộc tính tập lệnh (Project Settings > Script properties):
 *   JOURNAL_INTAKE_KEY  = jk_...   (tạo trong Nhật ký > Cài đặt)
 *   JOURNAL_INTAKE_URL  = https://<gateway>/api/elite/journal/intake/eod
 */

// Sửa cho đúng người gửi / tiêu đề thư của VPS. Ví dụ: 'from:(@vps.com.vn) subject:("báo cáo" OR "sao kê") newer_than:7d'
var QUERY = 'from:(@vps.com.vn) newer_than:7d -label:journal/sent';
var DONE_LABEL = 'journal/sent';
var MAX_PER_RUN = 20;

function processVpsReports() {
  var props = PropertiesService.getScriptProperties();
  var key = props.getProperty('JOURNAL_INTAKE_KEY');
  var url = props.getProperty('JOURNAL_INTAKE_URL');
  if (!key || !url) throw new Error('Thiếu JOURNAL_INTAKE_KEY hoặc JOURNAL_INTAKE_URL trong Script properties.');
  if (url.indexOf('https://') !== 0) throw new Error('JOURNAL_INTAKE_URL phải là https.');

  var label = GmailApp.getUserLabelByName(DONE_LABEL) || GmailApp.createLabel(DONE_LABEL);
  var threads = GmailApp.search(QUERY, 0, MAX_PER_RUN);
  threads.forEach(function (thread) {
    var ok = true;
    thread.getMessages().forEach(function (msg) {
      var body = msg.getPlainBody() || msg.getBody();
      var payload = {
        messageId: msg.getHeader('Message-ID') || msg.getId(),
        subject: msg.getSubject(),
        date: Utilities.formatDate(msg.getDate(), 'Asia/Ho_Chi_Minh', 'yyyy-MM-dd'),
        text: String(body).slice(0, 200000)
      };
      var res = UrlFetchApp.fetch(url, {
        method: 'post',
        contentType: 'application/json',
        headers: { 'X-Journal-Intake': key },
        payload: JSON.stringify(payload),
        muteHttpExceptions: true
      });
      var code = res.getResponseCode();
      if (code !== 200) {
        ok = false;
        // Không in nội dung thư hay khoá vào nhật ký chạy.
        console.warn('Gửi thất bại, mã ' + code + ' — ' + payload.subject);
      }
    });
    if (ok) thread.addLabel(label);
  });
}
