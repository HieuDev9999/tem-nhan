# Tem Nhãn

Nhập danh sách từ Excel, in ra những tờ tem giá và mã vạch ngay trên máy in ở nhà.

![Danh sách hàng mẫu và tờ tem A4](docs/man-hinh.jpg)

## Làm được gì

- **Nhập Excel hoặc CSV, dán từ Excel, hoặc gõ tay.** Các cột tên, giá bán, giá gốc, mã, đơn vị, số lượng tem, hạn dùng được đoán sẵn. Đoán sai thì chọn lại. Cột giá vốn không được đoán thành giá bán.
- **Tự vẽ mã vạch.** EAN-13, EAN-8, Code 128 và QR. Số kiểm tra được tính lại từng mã. Sai một số thì được báo, kèm số đúng.
- **In tiếp trên tờ dùng dở.** Chạm vào những tem đã bóc, phần còn lại tự dồn vào ô trống. In xong, công cụ nhớ giúp chỗ trống cho lần sau.
- **Căn máy in bằng thước.** In một trang thử, đo bốn số, gõ vào. Từ đó bản in được dời và co giãn để trúng ô tem.
- **Báo trước tem khó quét.** Vạch mảnh hơn 0,25 mm thì có cảnh báo và cách sửa.
- **Sáu mẫu tem.** Kệ siêu thị, giảm giá, treo quần áo, tem phụ có HSD, mã tối giản, kệ kho. Tên dài thì chữ nhỏ lại, rồi xuống dòng. Chỉ khi hết chỗ mới cắt bớt, và luôn có cảnh báo.
- **Nhiều khổ giấy.** A4 loại 8, 14, 21, 24, 40, 65 tem. A5 loại 10 tem. Cuộn nhiệt 50 × 30, 40 × 30, 35 × 22 (2 hoặc 3 cột), khổ 58 mm và 80 mm. Mọi kích thước đều sửa được theo tờ tem thật.
- **Chỉ mực đen** cho máy in nhiệt. Bề ngang vạch được làm tròn theo độ nét 203 hoặc 300 dpi của máy.

## Dùng ngay

1. Tải file `dist/tem-nhan.html` về máy.
2. Mở bằng Chrome, Edge hoặc Cốc Cốc trên máy tính. Không cần cài gì, không cần mạng.
3. Bấm "Xóa mẫu, làm tem của bạn", rồi nhập file Excel.
4. Chọn khổ giấy, bấm nút In màu đỏ.
5. Trong hộp thoại in: **tỷ lệ 100%**, **lề Không có**, tắt đầu trang và chân trang. Muốn có file PDF thì chọn "Lưu dưới dạng PDF" ở chính hộp thoại đó.

Lần đầu nên in lên giấy thường, chồng lên tờ tem rồi soi trước đèn. Nếu lệch thì vào mục Căn máy in.

## Ví dụ

Gõ vào một dòng:

| Tên hàng | Giá bán | Giá gốc | Mã | Đơn vị | Số tem |
|---|---|---|---|---|---|
| Gạo thơm hạt dài | 125k | 139.000 | 2000000000022 | túi 5 kg | 3 |

Với mẫu Giảm giá, khổ A4 21 tem (63,5 × 38,1 mm), công cụ in ra 3 tem ghi 125.000 ₫, giá gạch 139.000 ₫, nhãn −10% và mã EAN-13 có vạch mảnh nhất 0,36 mm.

Vài trường hợp khác:

- Mã `4006381333932`: "Số cuối phải là 1, không phải 2", kèm nút sửa thành `4006381333931`.
- Mã `LO-HANG-2027-AB-000123` trên tem rộng 38,1 mm: báo vạch mảnh nhất chỉ 0,13 mm, cần tem rộng từ 70 mm, hoặc in dạng QR.
- Đo trang thử thấy dấu cộng cách mép trái 21,4 mm thay vì 20 mm, thước 150 mm chỉ dài 148,5 mm: gõ hai số đó, bản in sau được dời và giãn ra để bù lại.

## Mã nội bộ, xin đọc trước khi dùng

Mã vạch không chứa được chữ có dấu tiếng Việt. Khi hàng chưa có mã, công cụ tạo mã EAN-13 bắt đầu bằng 20 đến 29. Dải số này dành cho **dùng trong nội bộ cửa hàng**. Cửa hàng khác có thể dùng trùng số.

Hàng muốn bán ra siêu thị, sàn hay cửa hàng khác cần mã số mã vạch được cấp chính thức. Công cụ này không cấp và không thay cho việc đăng ký đó.

Cân điện tử ở quầy thịt, rau thường in mã đầu 20 đến 29 có chứa khối lượng hoặc giá. Nếu cửa hàng có cân như vậy, chọn hai số đầu khác trong mục Mã và mực.

## Giới hạn

- Các bộ kiểm thử giải mã được mọi mẫu có sẵn từ hình vẽ. Đầu máy quét, mực và giấy thật thì mỗi nơi một khác. Hãy quét thử vài tem trước khi in nhiều.
- Trình duyệt không đọc được máy in đang để tỷ lệ bao nhiêu. Bạn phải tự chọn 100% và lề Không có.
- Safari và trình duyệt trên điện thoại có thể bỏ qua khổ giấy của cuộn nhiệt. In cuộn nên dùng Chrome hoặc Edge trên máy tính, và đặt đúng khổ tem trong phần cài đặt máy in.
- Nhiều máy in gia đình không in được 3 đến 5 mm sát mép giấy.
- Kích thước tem có sẵn là số thường gặp, không phải của một hãng cụ thể. Hãy đo tờ tem thật.
- Mẫu tem phụ chỉ là cách trình bày. Công cụ không kiểm tra nội dung bắt buộc trên nhãn hàng hóa.
- Chưa có GS1-128, DataMatrix, logo riêng. File .xls đời cũ cần lưu lại thành .xlsx.
- Mỗi lần in tối đa 5.000 tem, mỗi danh sách tối đa 5.000 dòng.

## Dữ liệu và riêng tư

Danh sách nằm trong trình duyệt của bạn (localStorage). Công cụ không gọi mạng, không đếm lượt dùng, không cần tài khoản. Xóa dữ liệu trình duyệt là mất danh sách, nên hãy dùng Dữ liệu, Sao lưu ra file.

## Cho người viết code

```
index.html, style.css   giao diện
app.js                  nối giao diện với phần tính toán
core.js                 đọc giá, đoán cột, khổ giấy, xếp tem, căn máy in
labels.js               dàn trang từng con tem và trang in thành SVG
barcode.js              EAN-13, EAN-8, Code 128
peel.js                 hình học và chuyển động khi bóc tem
lib/metrics.js          bề ngang từng ký tự của phông, để cỡ chữ giống nhau ở mọi nơi
lib/                    chuyển động, QR, đọc ghi Excel
test/                   kiểm thử, có bộ giải mã EAN và Code 128 viết riêng
dist/tem-nhan.html      bản một file
```

```
npm install
npm test
npm run build
```

Muốn thêm một mẫu tem: thêm một hàm vào `T` trong `labels.js` và một dòng vào `TEMPLATES` trong `core.js`. Kiểm thử sẽ tự chạy mẫu mới trên mọi khổ giấy.

## Cách dự án này có thể kiếm tiền

Không có gì chắc chắn sẽ có thu nhập, và giấy phép MIT cho phép người khác sao chép. Vài hướng thực tế:

1. **Cài đặt và căn máy tại chỗ** cho cửa hàng: đo tờ tem, căn máy in, dọn file Excel, in mẻ đầu tiên.
2. **Làm mẫu tem riêng** theo logo, màu và khổ tem của từng cửa hàng.
3. **Bán kèm giấy tem, cuộn nhiệt** đã có sẵn khổ giấy đúng trong công cụ.
4. **Bản mở rộng tách riêng**: nối với phần mềm bán hàng, in theo phiếu nhập, dùng chung danh sách nhiều máy.

## Giấy phép

Mã nguồn: MIT. Phông Big Shoulders Display và Be Vietnam Pro: SIL Open Font License, xem thư mục `fonts/`. Mã QR dùng qrcode-generator của Kazuhiko Arase, giấy phép MIT. "QR Code" là nhãn hiệu của DENSO WAVE.

## English

Tem Nhãn prints price and barcode label sheets from an Excel or CSV list, in the browser, offline, from one HTML file. It draws EAN-13, EAN-8, Code 128 (shortest A/B/C encoding) and QR as SVG, lays them out in exact millimetres on A4, A5 or thermal rolls, starts at any free position on a part-used sheet, and corrects printer offset and scale from a printed ruler page. It warns when the narrowest bar falls below 0.25 mm. Generated codes use the 20 to 29 in-store prefix and are not registered product numbers. Print at 100% scale with no margins, preferably from Chrome or Edge on a desktop. MIT licensed.
