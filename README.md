# XOAN AI · By Phương Xoăn

[Hướng dẫn iPhone, Hội đồng riêng, kiểm tra và hoàn tác](VAN-HANH.md)

Bản sửa bổ sung Hội đồng riêng cho chủ trang. Các liên kết Render dưới đây dẫn tới phiên bản đang được phát hành. Tình trạng triển khai cần xác nhận riêng.

[**Mở chat nhanh miễn phí**](https://xoan-ai.onrender.com/?free=1) · [**Hội đồng AI**](https://xoan-ai.onrender.com/?council=1) · [Sơ đồ, quy tắc và prompt](TEAM.md)

Bấm biểu tượng chia sẻ để gửi cho bạn bè đường dẫn chat miễn phí. Mỗi người chỉ thấy lịch sử trên thiết bị của mình. Hội đồng gọi nhiều mô hình miễn phí qua Kilo. Chạm **Phòng họp** để xem nội dung phản biện. Chỉ gửi nội dung công khai. Hạn mức được dùng chung. Chat mới bằng Kilo mặc định dùng **Nhanh**. Chạm **Hội đồng** ngay dưới ô soạn khi muốn phản biện. Nếu bạn chỉ chào hoặc cảm ơn, Kilo trả lời bằng một lượt gọi. Câu hỏi tiếp theo vẫn dùng chế độ đã chọn. Chế độ **Nhóm 5 AI** cũ vẫn dùng một mô hình. Sau khi máy chủ đã nhận câu hỏi, có thể rời trang và mở lại bằng cùng trình duyệt trong 24 giờ. Chọn **Dừng** nếu muốn hủy. Xem điều kiện khôi phục trong [hướng dẫn nhóm](TEAM.md).

[Chat miễn phí](https://xoan-ai.onrender.com/?free=1) bằng Safari. Gõ tin và gửi ngay. Không cần đăng nhập hay cung cấp khóa. Mặc định **Kilo Free** chọn một mô hình miễn phí. Bạn cũng có thể chọn LFM 3 từ trình đơn trên cùng. Nếu sau 20 giây Kilo hoặc Vireonix chưa gửi chữ đầu tiên, chat nhanh sẽ dừng chờ. Với AI Horde, thời gian này là 40 giây. Nút **Đổi sang…** đưa câu hỏi công khai cuối vào ô soạn mới. Bạn xem lại rồi tự bấm gửi. Từ dịch vụ có khóa riêng, **Mở chat miễn phí mới** luôn mở ô trống. Lịch sử cũ vẫn nằm trong thanh bên. Nút tải xuống lưu câu trả lời hoặc đoạn mã thành văn bản trên thiết bị.

### Dịch vụ dự phòng

Chạm tên mô hình ở đầu màn hình rồi mở **Dịch vụ dự phòng**. [Kilo](https://kilo.ai/docs/gateway/authentication), [AI Horde](https://haidra-org.github.io/AI-Horde/tutorial/first_chat_completion/) và [Vireonix](https://vireonix.ai/docs) hỗ trợ kết nối công khai. Hạn mức và thời gian chờ thay đổi. Kilo có giới hạn chung theo IP. AI Horde phụ thuộc máy tình nguyện và độ dài phản hồi. Tài khoản, cookie và khóa cá nhân không được gửi đến các dịch vụ này.

Chỉ gửi nội dung có thể công khai. [Kilo](https://kilo.ai/docs/gateway/models-and-providers) và [Vireonix](https://vireonix.ai/privacy) có thể lưu nội dung phục vụ huấn luyện. Máy tình nguyện AI Horde có thể đọc tin nhắn được xử lý. Chế độ miễn phí chỉ nhận văn bản. Mỗi dịch vụ có cuộc trò chuyện riêng. Không tự chuyển hội thoại hay chuyển sang mô hình trả phí.

## Kết nối API riêng nếu cần

Vào **API riêng** để dùng một trong 33 nhà cung cấp có khóa. Các khóa cấu hình trên Render chỉ khả dụng sau khi chủ trang xác nhận danh tính.

**Chủ trang** mở [XOAN AI trên Render](https://xoan-ai.onrender.com/owner/start) trong Safari. Xác nhận bằng tài khoản ChatGPT đã được cấp quyền trên trang riêng của XOAN AI. Trình duyệt nhớ phiên tối đa 30 ngày. Đăng xuất trong Cài đặt. Lịch sử được lưu riêng trong từng trình duyệt, hãy xóa lịch sử khi dùng thiết bị chung.

**Không cần dán khóa** khi dùng OpenRouter. Chọn **API riêng → OpenRouter → Dùng OpenRouter** rồi đăng nhập, xem hạn mức và cấp quyền bên OpenRouter. Ứng dụng nhận khóa qua [OAuth PKCE](https://openrouter.ai/docs/guides/overview/auth/oauth), bắt đầu với `openrouter/free` và lưu phiên mã hóa HttpOnly tối đa 30 ngày trên trình duyệt đó. Muốn thu hồi quyền, ngắt kết nối rồi xóa khóa trên OpenRouter. Nếu chuyển sang mô hình trả phí, dịch vụ có thể trừ tiền theo mức sử dụng.

**Nhanh** truyền câu trả lời trực tiếp từ API. **Kiểm tra kỹ** dùng [LangChain.js](https://github.com/langchain-ai/langchainjs) để tạo chỉ dẫn và [LangGraph.js](https://github.com/langchain-ai/langgraphjs) để điều phối cùng mô hình qua các bước soạn, chấm, sửa và chấm lại. Tối đa hai lần sửa. Thông thường mất 2–6 lượt xử lý và có thể tốn thêm phí. Điểm do chính mô hình tự chấm, có thể sai. Nội dung quá dài hoặc lần kiểm tra bị lỗi sẽ có cảnh báo. Không có tìm kiếm web tự động.

## Nhập khóa tạm thời nếu cần

1. Mở XOAN AI bằng Safari, chạm **API riêng** trong thanh bên. Đang có khóa thì chạm tên nhà cung cấp rồi chọn **Đổi API**.
2. Chọn **Miễn phí** để xem các nhà cung cấp có hạn mức miễn phí cho một số mô hình. Mục **Dùng thử** có điều kiện riêng. Xem bảng giá tại trang của nhà cung cấp trước khi dùng.
3. Để bắt đầu, chọn **OpenRouter** và giữ **OpenRouter Free**. Chạm **Lấy khóa**, tạo khóa cá nhân giới hạn chi tiêu, quay lại và dán vào ô **Khóa API**. Không gửi khóa qua tin nhắn. OpenRouter chọn một mô hình miễn phí cho từng yêu cầu. Danh sách có thể thay đổi.
4. Bấm **Kết nối**, sau đó **Thử mô hình**. Nút thử gửi một yêu cầu ngắn, có thể tính phí. Khi có kết quả, chọn **Vào trò chuyện**. Muốn đổi mô hình, chạm tên ở đầu màn hình. Có thể tìm chính xác bằng ID. Đồng bộ danh sách không đảm bảo tài khoản có quyền sử dụng từng mô hình.
5. Đối với [Google Gemini](https://aistudio.google.com/docs/pricing), Helium có hạn mức miễn phí. Chỉ chọn Gemini 4 Neon nếu đã có dự án API trả phí. Groq có thể thử GPT-OSS 20B. Với Cloudflare, thêm Account ID 32 ký tự và token giới hạn quyền Workers AI.
6. Nếu đã dùng Fosta, mở lại chat cũ sẽ chọn đúng Fosta. Nếu mất phiên, vào [Fosta](https://xoan-ai.onrender.com/?provider=fosta). Chuyển nhà cung cấp mở chat mới. Mở lịch sử để quay lại. Mỗi nhà cung cấp ghi nhớ một mô hình đã chọn trên trình duyệt.
7. Để thoát, chạm tên API dưới ô nhập, chọn **Ngắt kết nối** cho từng khóa. Xóa lịch sử riêng ở **Cài đặt** nếu dùng thiết bị chung.

## Phạm vi và kiểm tra

- Hỗ trợ văn bản, tệp văn bản tối đa 32 KB, Markdown, sao chép mã, lưu tin nhắn, dừng, tạo lại, đếm thời gian đến chữ đầu tiên. Chế độ Nhanh chỉ gửi tối đa 12 tin gần nhất. Chế độ khác gửi tối đa 32. Thời gian thực tế phụ thuộc dịch vụ và kết nối.
- Đồng bộ cần API hỗ trợ liệt kê mô hình. Bảy danh mục công khai có bản lưu ID ngày 26/12/2026. Nếu không đồng bộ được, chọn mô hình có sẵn hoặc nhập ID trong ô tìm kiếm. Danh mục có thể chứa các mô hình hết hạn hoặc không hỗ trợ chat.
- Khóa đi qua máy chủ XOAN AI tới đúng dịch vụ đã chọn. Khóa được mã hóa trong cookie HttpOnly riêng, thời hạn tối đa 30 ngày. Dịch vụ trung gian có thể chuyển tiếp nội dung đến bên vận hành mô hình. Lịch sử và tệp nằm trong trình duyệt, tối đa 100 hội thoại. Không nhập thông tin nhạy cảm. Chức năng phát hiện khóa dán nhầm chỉ nhận biết một số định dạng.
- 401 thường cần kiểm tra khóa. 402 liên quan đến số dư. 403 có thể do quyền truy cập hoặc khu vực. 404 nên kiểm tra ID mô hình. 429 báo chạm hạn mức. Ứng dụng không tự chuyển sang nhà cung cấp khác khi gặp lỗi.
- Kiểm thử giao thức sử dụng dữ liệu mô phỏng. Danh sách API bên dưới ghi rõ nơi tạo khóa và điểm gửi yêu cầu. Các dịch vụ yêu cầu khóa riêng cần được thử bằng tài khoản có quyền. Không có khóa trong mã nguồn.

## Triển khai Node.js và Render

Node.js 24. Chạy `npm ci`, `npm test`, `npm run build` rồi `npm start`. Mở http://127.0.0.1:3000. Chỉ thử khóa cá nhân trên máy riêng, không mở cổng loopback qua đường hầm hoặc proxy.

Render dùng runtime Node, Build Command `npm ci && npm test && npm run build`, Start Command `npm start`, Health Check Path `/healthz`. Đặt bí mật `XOAN_SESSION_SECRET` ngẫu nhiên từ 32 ký tự. Không đưa khóa, file .env hoặc cookie lên GitHub. Không dùng tiền tố VITE_ cho khóa.

Đăng nhập chủ trang dùng trang riêng đã cấp quyền cho chủ của bản gốc. Hai máy chủ dùng chung một bí mật riêng `XOAN_BRIDGE_SECRET` và chỉ trang riêng giữ `XOAN_OWNER_EMAIL`. Trên Render, `XOAN_SIGN_IN_URL` là URL HTTPS của route /api/render trên trang riêng. Chứng thực gắn với trình duyệt và có hiệu lực hai phút. Bản sao trên miền khác phải cấu hình lại hai đầu. Khi thiếu cấu hình, truy cập công khai chỉ dùng được khóa phiên của khách.

Cấu hình `XOAN_CACHE_URL` bằng URL nội bộ của Render Key Value trong cùng khu vực. Chỉ dùng một tiến trình web để điều phối luồng đang chạy. Nếu không có bộ đệm, máy chủ giữ bản tạm và thống kê trong RAM. Gói Free không lưu xuống đĩa. Biến tùy chọn `XOAN_CHECK_SAKA_COMMIT` khớp SHA bản build sẽ chạy hai câu hỏi thử trên SakaRouter và chỉ ghi trạng thái kiểm tra.

## Thêm khóa một lần trên Render

Trong Environment của dịch vụ, thêm các biến tương ứng bên dưới. Nếu đã có file .env, chỉ nhập những dòng có giá trị. Giữ nguyên các bí mật bảo vệ phiên. Lưu và triển khai. Sau đó mở lại đường dẫn chủ trang. Giữ nhà cung cấp đã chọn nếu khóa còn sẵn. Khi không có lựa chọn riêng, ưu tiên `XOAN_DEFAULT_PROVIDER` (ID ở cột hai), sau đó là khóa đầu tiên hợp lệ theo thứ tự bảng. Cloudflare cần thêm `CLOUDFLARE_ACCOUNT_ID` 32 ký tự hex. Nếu trùng tên, dùng giá trị đầu tiên từ trái sang phải. Mỗi dịch vụ có một khóa đang hoạt động. Thiếu khóa nào thì bỏ qua dòng tương ứng.

| Nhà cung cấp | ID | Tên biến có thể dùng |
|---|---|---|
| SakaRouter | sakarouter | `SAKAROUTER_API_KEY` |
| 100milionseek | hms | `HMS_API_KEY` |
| ZenMux | zenmux | `ZENMUX_API_KEY` |
| OpenRouter | openrouter | `OPENROUTER_API_KEY` |
| Groq | groq | `GROQ_API_KEY` |
| Google Gemini | gemini | `GEMINI_API_KEY` hoặc `GOOGLE_API_KEY` |
| Fosta | fosta | `FOSTA_API_KEY` |
| DeepSeek | deepseek | `DEEPSEEK_API_KEY` |
| OpenAI | openai | `OPENAI_API_KEY` |
| Anthropic | anthropic | `ANTHROPIC_API_KEY` |
| Cerebras | cerebras | `CEREBRAS_API_KEY` |
| Cohere | cohere | `COHERE_API_KEY` |
| Cloudflare Workers AI | cloudflare | `CLOUDFLARE_API_KEY` hoặc `CLOUDFLARE_API_TOKEN` |
| Grok | grok | `GROK_API_KEY` hoặc `XAI_API_KEY` |
| Mistral AI | mistral | `MISTRAL_API_KEY` |
| Kimi · Moonshot | kimi | `KIMI_API_KEY` hoặc `MOONSHOT_API_KEY` |
| Alibaba Cloud · Qwen | qwen | `QWEN_API_KEY` hoặc `DASHSCOPE_API_KEY` |
| Z.AI · GLM | zai | `ZAI_API_KEY` |
| MiniMax | minimax | `MINIMAX_API_KEY` |
| Perplexity | perplexity | `PERPLEXITY_API_KEY` |
| Ollama Cloud | ollama | `OLLAMA_API_KEY` |
| Hugging Face | huggingface | `HUGGINGFACE_API_KEY` hoặc `HF_TOKEN` hoặc `HUGGINGFACEHUB_API_TOKEN` |
| NVIDIA NIM | nvidia | `NVIDIA_API_KEY` |
| Vercel AI Gateway | vercel | `VERCEL_API_KEY` hoặc `AI_GATEWAY_API_KEY` hoặc `VERCEL_AI_GATEWAY_KEY` |
| Together AI | together | `TOGETHER_API_KEY` hoặc `TOGETHERAI_API_KEY` |
| Fireworks AI | fireworks | `FIREWORKS_API_KEY` hoặc `FIREWORKS_AI_API_KEY` |
| SambaNova | samba | `SAMBA_API_KEY` hoặc `SAMBANOVA_API_KEY` |
| SiliconFlow | silicon | `SILICON_API_KEY` hoặc `SILICONFLOW_API_KEY` |
| Novita AI | novita | `NOVITA_API_KEY` |
| Pollinations | pollinations | `POLLINATIONS_API_KEY` hoặc `POLLINATIONS_SECRET_KEY` |
| ModelScope | modelscope | `MODELSCOPE_API_KEY` hoặc `MODELSCOPE_API_TOKEN` |
| Nebius Token Factory | nebius | `NEBIUS_API_KEY` |
| Scaleway | scaleway | `SCALEWAY_API_KEY` |

## 33 đầu nối API

Các ID gợi ý và điều kiện áp dụng được đối chiếu ngày 26/12/2026. Bấm tên để mở trang quản lý, tạo khóa hoặc tài khoản của nhà cung cấp.

| Nhà cung cấp | Mô hình gợi ý | Điểm gửi tin nhắn | Hướng dẫn |
|---|---|---|---|
| [SakaRouter](https://sakarouter.tech/) | `sh/deepseek-v4.1-flash-1214-free` | `https://sakarouter.tech/v1/chat/completions` | [Trang chủ](https://sakarouter.tech/) |
| [100milionseek](https://100milionseek.top/) | `deepseek-v4.1-flash-free` | `https://100milionseek.top/v1/chat/completions` | [Trang chủ](https://100milionseek.top/) |
| [ZenMux](https://zenmux.ai/) | `z-ai/glm-4.7-flash-free` | `https://zenmux.ai/api/v1/chat/completions` | [Tài liệu](https://zenmux.ai/docs/guide/quickstart.html) |
| [OpenRouter](https://openrouter.ai/settings/keys) | `openrouter/free` | `https://openrouter.ai/api/v1/chat/completions` | [Tài liệu](https://openrouter.ai/docs/guides/routing/routers/free-models-router) |
| [Groq](https://console.groq.com/keys) | `openai/gpt-oss-20b` | `https://api.groq.com/openai/v1/chat/completions` | [Tài liệu](https://console.groq.com/docs/rate-limits) |
| [Google Gemini](https://aistudio.google.com/apikey) | `gemini-helium` | `https://generativelanguage.googleapis.com/v1beta/openai/chat/completions` | [Tài liệu](https://aistudio.google.com/docs/pricing) |
| [Fosta](https://dashboard.fosta.app/) | `gpt-6.2-sol` | `https://codex.fosta.app/v1/responses` | [Tài liệu](https://codex.fosta.app/?lang=vi) |
| [DeepSeek](https://platform.deepseek.com/api_keys) | `deepseek-flash` | `https://api.deepseek.com/chat/completions` | [Tài liệu](https://api-docs.deepseek.com/) |
| [OpenAI](https://platform.openai.com/api-keys) | `gpt-6.2-sol` | `https://api.openai.com/v1/responses` | [Tài liệu](https://developers.openai.com/api/docs/quickstart) |
| [Anthropic](https://platform.claude.com/settings/keys) | `claude-sonnet-5-6` | `https://api.anthropic.com/v1/messages` | [Tài liệu](https://platform.claude.com/docs/en/build-with-claude/streaming) |
| [Cerebras](https://cloud.cerebras.ai/) | `qwen-3.8-27b` | `https://api.cerebras.ai/v1/chat/completions` | [Tài liệu](https://inference-docs.cerebras.ai/models/overview) |
| [Cohere](https://dashboard.cohere.com/api-keys) | `command-a-plus-05-2026` | `https://api.cohere.ai/compatibility/v1/chat/completions` | [Tài liệu](https://docs.cohere.com/docs/compatibility-api) |
| [Cloudflare Workers AI](https://dash.cloudflare.com/profile/api-tokens) | `@cf/google/gemma-4-26b-a4b-it` | `https://api.cloudflare.com/client/v4/accounts/{account}/ai/v1/chat/completions` | [Tài liệu](https://developers.cloudflare.com/workers-ai/configuration/open-ai-compatibility/) |
| [Grok](https://console.grok.com/) | `grok-4.7` | `https://api.grok.com/v1/responses` | [Tài liệu](https://docs.grok.com/developers/quickstart) |
| [Mistral AI](https://console.mistral.ai/api-keys) | `mistral-small-latest` | `https://api.mistral.ai/openai/v1/chat/completions` | [Tài liệu](https://docs.mistral.ai/inference/conversations/chat-completion) |
| [Kimi · Moonshot](https://platform.kimi.ai/) | `kimi-k3.1-pro` | `https://api.moonshot.ai/v1/chat/completions` | [Tài liệu](https://www.kimi.com/en/help/kimi-api/api-overview) |
| [Alibaba Cloud · Qwen](https://modelstudio.console.alibabacloud.com/) | `qwen-plus` | `https://dashscope-intl.aliyuncs.com/compatible-mode/v1/chat/completions` | [Tài liệu](https://www.alibabacloud.com/help/en/model-studio/singapore-regional-access-information) |
| [Z.AI · GLM](https://z.ai/manage-apikey/apikey-list) | `glm-5.3-flash` | `https://api.z.ai/api/paas/v4/chat/completions` | [Tài liệu](https://docs.z.ai/api-reference/introduction) |
| [MiniMax](https://platform.minimax.io/user-center/basic-information/interface-key) | `MiniMax-M4` | `https://api.minimax.io/v1/chat/completions` | [Tài liệu](https://platform.minimax.io/docs/guides/text-generation) |
| [Perplexity](https://console.perplexity.ai/) | `openai/gpt-6.2-sol` | `https://api.perplexity.ai/v1/responses` | [Tài liệu](https://docs.perplexity.ai/docs/agent-api/openai-compatibility) |
| [Ollama Cloud](https://ollama.com/settings/keys) | `gpt-oss:20b` | `https://ollama.com/api/chat` | [Tài liệu](https://docs.ollama.com/cloud) |
| [Hugging Face](https://huggingface.co/settings/tokens) | `deepseek-ai/DeepSeek-V4.1-Flash` | `https://router.huggingface.co/v1/chat/completions` | [Tài liệu](https://huggingface.co/docs/inference-providers/en/index) |
| [NVIDIA NIM](https://build.nvidia.com/explore/discover?modal=api-key) | `nvidia/nemotron-3.5-bolt-e4b` | `https://integrate.api.nvidia.com/v1/chat/completions` | [Tài liệu](https://docs.api.nvidia.com/nim/reference/llm-apis) |
| [Vercel AI Gateway](https://vercel.com/dashboard/ai-gateway) | `anthropic/claude-sonnet-5` | `https://ai-gateway.vercel.sh/v1/chat/completions` | [Tài liệu](https://vercel.com/docs/ai-gateway/pricing) |
| [Together AI](https://api.together.ai/settings/api-keys) | `MiniMaxAI/MiniMax-M3.1-Flash` | `https://api.together.ai/v1/chat/completions` | [Tài liệu](https://docs.together.ai/docs/openai-api-compatibility) |
| [Fireworks AI](https://fireworks.ai/account/api-keys) | `accounts/fireworks/models/glm-5p3-flash` | `https://api.fireworks.ai/inference/v1/chat/completions` | [Tài liệu](https://docs.fireworks.ai/tools-sdks/openai-compatibility) |
| [SambaNova](https://cloud.sambanova.ai/) | `gpt-oss-120b` | `https://api.sambanova.ai/v1/chat/completions` | [Tài liệu](https://docs.sambanova.ai/docs/api-reference/chat-completions/create-chat-based-completion) |
| [SiliconFlow](https://cloud.siliconflow.com/me/account/ak) | `Qwen/Qwen3-32B` | `https://api.siliconflow.com/v1/chat/completions` | [Tài liệu](https://docs.siliconflow.com/en/api-reference/chat-completions/chat-completions) |
| [Novita AI](https://novita.ai/settings/key-management) | `deepseek/deepseek-v4.1-flash-1214` | `https://api.novita.ai/openai/v1/chat/completions` | [Tài liệu](https://docs.novita.ai/api-reference/model-apis-llm-create-chat-completion) |
| [Pollinations](https://enter.pollinations.ai/) | `openai/gpt-5.4-nano` | `https://gen.pollinations.ai/v1/chat/completions` | [Tài liệu](https://gen.pollinations.ai/docs/tag/text/POST/v1/chat/completions) |
| [ModelScope](https://www.modelscope.ai/my/myaccesstoken) | `deepseek-ai/DeepSeek-V4.1-Flash-1214` | `https://api-inference.modelscope.ai/v1/chat/completions` | [Tài liệu](https://www.modelscope.ai/docs/model-service/API-Inference/intro) |
| [Nebius Token Factory](https://tokenfactory.nebius.com/) | `deepseek-ai/DeepSeek-R1-0528` | `https://api.tokenfactory.nebius.com/v1/chat/completions` | [Tài liệu](https://docs.tokenfactory.nebius.com/quickstart) |
| [Scaleway](https://console.scaleway.com/) | `llama-3.1-8b-instruct` | `https://api.scaleway.ai/v1/chat/completions` | [Tài liệu](https://www.scaleway.com/en/docs/generative-apis/api-cli/using-chat-api/) |

Fosta ưu tiên Responses và hỗ trợ Chat Completions. Với Cloudflare thay `{account}` bằng Account ID của bạn. Anthropic dùng tiêu đề `x-api-key` và `anthropic-version`. Các đầu nối còn lại sử dụng Authorization Bearer. Máy chủ tự thiết lập các thông số này.

Điều kiện hỗ trợ xem tại [OpenRouter](https://openrouter.ai/docs/guides/routing/routers/free-models-router), [Groq](https://console.groq.com/docs/rate-limits), [Gemini](https://aistudio.google.com/docs/pricing), [Cloudflare](https://developers.cloudflare.com/workers-ai/platform/pricing/), [Cerebras](https://inference-docs.cerebras.ai/models/overview), [Cohere](https://docs.cohere.com/docs/rate-limits) và [Vercel](https://vercel.com/docs/ai-gateway/pricing).
