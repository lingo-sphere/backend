const { storeMedia, lookupMedia } = require('../apps/media-service/maintenance/managed-media-client.cjs');
/**
 * @file seed-context-pictures.ts
 * @description Script upload 24 ảnh từ D:\IUH\KLTN\Lingo-sphere\context-image-downloader
 * lên Cloudflare R2 và nạp 24 bài tập DESCRIBE_PICTURE vào MongoDB practice_db
 */

import dns from 'dns';
dns.setServers(['8.8.8.8', '1.1.1.1']);
import * as dotenv from 'dotenv';
dotenv.config();

import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';

const SOURCE_BASE_DIR = 'D:\\IUH\\KLTN\\Lingo-sphere\\context-image-downloader';

interface PictureExerciseDef {
  fileName: string;
  contextCode: 'BUS_STOP' | 'CAFE_SEATING_AREA' | 'GAS_STATION';
  contextPath: string[];
  title: string;
  title_vi: string;
  description: string;
  description_vi: string;
  prompt_text_en: string;
  prompt_text_vi: string;
  target_phonetics: string[];
  target_grammar_codes: string[];
  expected_keywords: string[];
  expected_structure: string[];
  difficulty_level: 'EASY' | 'MEDIUM' | 'HARD';
  cefr_level: 'A2' | 'B1' | 'B2';
}

const PICTURE_EXERCISES: PictureExerciseDef[] = [
  // =========================================================================
  // CONTEXT 1: BUS_STOP (12 ẢNH)
  // =========================================================================
  {
    fileName: 'bd86b1b35b3c135c8dfcfde343e378ac.png',
    contextCode: 'BUS_STOP',
    contextPath: ['Transportation', 'Public Transit', 'Bus Stop'],
    title: 'Commuters Waiting under Rainy Bus Shelter',
    title_vi: 'Hành khách chờ xe dưới mái che trạm xe buýt trời mưa',
    description: 'Describe the rainy city scene with passengers standing under the glass shelter waiting for their commute.',
    description_vi: 'Miêu tả khung cảnh thành phố ngày mưa với hành khách đứng dưới mái che kính chờ xe buýt.',
    prompt_text_en: 'Describe this rainy bus stop scene in detail: the weather, the people under the shelter, their clothing, and what they are holding.',
    prompt_text_vi: 'Mô tả chi tiết khung cảnh trạm xe buýt trời mưa: thời tiết, những người dưới mái che, trang phục và đồ vật họ đang cầm.',
    target_phonetics: ['/r/', '/w/', '/ʃ/', '/tʃ/'],
    target_grammar_codes: ['TENSES_PRESENT_CONTINUOUS', 'PREPOSITIONS_PLACE_TIME_BASIC'],
    expected_keywords: ['rainy', 'shelter', 'umbrella', 'commuters', 'raincoat', 'standing', 'waiting'],
    expected_structure: ['Present Continuous (is/are standing under...)', 'There are several people who are...', 'In the background, wet streets...'],
    difficulty_level: 'MEDIUM',
    cefr_level: 'B1',
  },
  {
    fileName: 'bus-stop-72171_1280.jpg',
    contextCode: 'BUS_STOP',
    contextPath: ['Transportation', 'Public Transit', 'Bus Stop'],
    title: 'Modern City Bus Arriving at Designated Stop',
    title_vi: 'Xe buýt thành phố hiện đại đang cập trạm dừng',
    description: 'Describe the arriving transit bus, the roadside infrastructure, and people preparing to board.',
    description_vi: 'Miêu tả chiếc xe buýt đang tiến vào trạm, hạ tầng ven đường và hành khách chuẩn bị lên xe.',
    prompt_text_en: 'Describe what you see: the approaching bus, the bus stop pole, the sidewalk, and the overall urban atmosphere.',
    prompt_text_vi: 'Miêu tả những gì bạn thấy: xe buýt đang tiến tới, cột biển báo trạm dừng, vỉa hè và bầu không khí đô thị.',
    target_phonetics: ['/b/', '/p/', '/s/', '/z/'],
    target_grammar_codes: ['TENSES_PRESENT_CONTINUOUS', 'NOUN_PHRASES_BASIC'],
    expected_keywords: ['city bus', 'approaching', 'sidewalk', 'curb', 'passengers', 'doors', 'urban'],
    expected_structure: ['The bus is approaching the curb', 'On the right side of the picture...', 'We can see a clear sunny day...'],
    difficulty_level: 'EASY',
    cefr_level: 'A2',
  },
  {
    fileName: 'imrs.jpg',
    contextCode: 'BUS_STOP',
    contextPath: ['Transportation', 'Public Transit', 'Bus Stop'],
    title: 'Passengers Queueing to Board the Morning Bus',
    title_vi: 'Hành khách xếp hàng lên xe buýt vào buổi sáng',
    description: 'Describe the orderly queue of passengers entering the front door of the transit bus.',
    description_vi: 'Miêu tả hàng người xếp hàng trật tự để bước lên cửa trước của xe buýt công cộng.',
    prompt_text_en: 'Describe the queue of commuters, their gestures, how they are entering the vehicle, and the surrounding street.',
    prompt_text_vi: 'Miêu tả hàng người chờ, cử chỉ của họ, cách họ bước lên phương tiện và đường phố xung quanh.',
    target_phonetics: ['/k/', '/b/', '/dʒ/', '/ŋ/'],
    target_grammar_codes: ['TENSES_PRESENT_CONTINUOUS', 'PREPOSITIONS_PLACE_TIME_BASIC'],
    expected_keywords: ['queue', 'boarding', 'front door', 'commuters', 'backpack', 'stepping onto', 'driver'],
    expected_structure: ['People are standing in a line...', 'In the foreground, a passenger is stepping...', 'Next to the bus...'],
    difficulty_level: 'MEDIUM',
    cefr_level: 'B1',
  },
  {
    fileName: 'istockphoto-1082098802-612x612.jpg',
    contextCode: 'BUS_STOP',
    contextPath: ['Transportation', 'Public Transit', 'Bus Stop'],
    title: 'Elderly Passenger Resting on Wooden Station Bench',
    title_vi: 'Hành khách lớn tuổi ngồi nghỉ trên ghế gỗ trạm dừng',
    description: 'Describe the peaceful moment of a senior citizen sitting on the bus stop bench waiting patiently.',
    description_vi: 'Miêu tả khoảnh khắc yên bình của cụ già ngồi trên ghế chờ trạm xe buýt và kiên nhẫn đợi chuyến xe.',
    prompt_text_en: 'Focus on the person seated on the bench: their posture, appearance, belongings, and the tranquil environment.',
    prompt_text_vi: 'Tập trung vào người đang ngồi trên ghế: tư thế, ngoại hình, đồ đạc mang theo và không gian xung quanh.',
    target_phonetics: ['/s/', '/t/', '/θ/', '/ð/'],
    target_grammar_codes: ['TENSES_PRESENT_CONTINUOUS', 'NOUN_PHRASES_BASIC'],
    expected_keywords: ['senior citizen', 'seated', 'bench', 'bag', 'patiently', 'peaceful', 'waiting'],
    expected_structure: ['An elderly person is sitting on...', 'Holding a bag on the lap...', 'The background shows...'],
    difficulty_level: 'EASY',
    cefr_level: 'A2',
  },
  {
    fileName: 'istockphoto-1082098888-612x612.jpg',
    contextCode: 'BUS_STOP',
    contextPath: ['Transportation', 'Public Transit', 'Bus Stop'],
    title: 'Young Traveler Examining Route Timetable Board',
    title_vi: 'Du khách trẻ đang chăm chú xem bảng lịch trình xe',
    description: 'Describe the commuter looking closely at the posted transit schedule board at the stop.',
    description_vi: 'Miêu tả hành khách đang nhìn chăm chú vào bảng lịch trình chuyến xe dán tại trạm.',
    prompt_text_en: 'Describe the individual checking the timetable: their focus, clothing, the schedule board, and what they might be planning.',
    prompt_text_vi: 'Mô tả người đang xem lịch trình: sự tập trung, trang phục, bảng giờ xe chạy và kế hoạch di chuyển.',
    target_phonetics: ['/tʃ/', '/ʃ/', '/tr/', '/dʒ/'],
    target_grammar_codes: ['TENSES_PRESENT_CONTINUOUS', 'MODAL_VERBS_DEDUCTION'],
    expected_keywords: ['timetable', 'schedule', 'route', 'checking', 'pointing', 'traveler', 'information'],
    expected_structure: ['The person is looking at the schedule...', 'She seems to be planning her route...', 'Mounted on the pole is...'],
    difficulty_level: 'MEDIUM',
    cefr_level: 'B1',
  },
  {
    fileName: 'istockphoto-1207323776-612x612.jpg',
    contextCode: 'BUS_STOP',
    contextPath: ['Transportation', 'Public Transit', 'Bus Stop'],
    title: 'Suburban Bus Stop along Green Countryside Road',
    title_vi: 'Trạm dừng xe buýt ngoại ô dọc theo con đường rợp bóng cây',
    description: 'Describe the quiet roadside bus shelter surrounded by trees and rural greenery.',
    description_vi: 'Miêu tả nhà chờ xe buýt ven đường yên tĩnh được bao bọc bởi cây xanh và khung cảnh ngoại ô.',
    prompt_text_en: 'Describe the rural shelter: the natural surroundings, the asphalt road, and the open outdoor atmosphere.',
    prompt_text_vi: 'Miêu tả nhà chờ vùng ngoại ô: cảnh quan thiên nhiên bao quanh, mặt đường nhựa và không gian thoáng đãng.',
    target_phonetics: ['/r/', '/l/', '/g/', '/k/'],
    target_grammar_codes: ['PREPOSITIONS_PLACE_TIME_BASIC', 'NOUN_PHRASES_BASIC'],
    expected_keywords: ['suburban', 'countryside', 'trees', 'roadside', 'quiet', 'asphalt', 'scenery'],
    expected_structure: ['Located on the side of the road...', 'Surrounded by lush green trees...', 'There is no crowd...'],
    difficulty_level: 'EASY',
    cefr_level: 'A2',
  },
  {
    fileName: 'istockphoto-1470075236-612x612.jpg',
    contextCode: 'BUS_STOP',
    contextPath: ['Transportation', 'Public Transit', 'Bus Stop'],
    title: 'Commuter Browsing Smartphone while Waiting for Bus',
    title_vi: 'Hành khách lướt điện thoại thông minh trong lúc chờ xe',
    description: 'Describe a modern commuter passing time with a smartphone at a glass bus stop.',
    description_vi: 'Miêu tả người đi làm hiện đại giết thời gian bằng điện thoại thông minh tại nhà chờ xe buýt kính.',
    prompt_text_en: 'Describe the commuter using their smartphone: their focus, posture, headphones, and the city sidewalk.',
    prompt_text_vi: 'Mô tả hành khách dùng điện thoại: sự chú ý, tư thế đứng/ngồi, tai nghe và vỉa hè thành phố.',
    target_phonetics: ['/sm/', '/f/', '/v/', '/z/'],
    target_grammar_codes: ['TENSES_PRESENT_CONTINUOUS', 'CONNECTORS_PHRASAL'],
    expected_keywords: ['smartphone', 'browsing', 'earphones', 'headphones', 'sidewalk', 'waiting', 'distracted'],
    expected_structure: ['The commuter is looking down at their phone...', 'Wearing headphones to listen to music...', 'While waiting for the next bus...'],
    difficulty_level: 'MEDIUM',
    cefr_level: 'B1',
  },
  {
    fileName: 'istockphoto-466716637-612x612.jpg',
    contextCode: 'BUS_STOP',
    contextPath: ['Transportation', 'Public Transit', 'Bus Stop'],
    title: 'Crowded Evening Rush Hour at Downtown Transit Hub',
    title_vi: 'Giờ cao điểm chiều tối đông đúc tại trạm trung chuyển trung tâm',
    description: 'Describe the bustling crowd of workers and students gathered at a busy metropolitan bus stop.',
    description_vi: 'Miêu tả đám đông nhộn nhịp gồm nhân viên văn phòng và học sinh tập trung tại điểm đón xe buýt trung tâm.',
    prompt_text_en: 'Describe the crowded scene: the variety of people, the rush-hour energy, the sunset lighting, and the busy traffic.',
    prompt_text_vi: 'Mô tả khung cảnh đông đúc: nhiều đối tượng khác nhau, năng lượng giờ cao điểm, ánh chiều tà và xe cộ nhộn nhịp.',
    target_phonetics: ['/kr/', '/dʒ/', '/ʃ/', '/tʃ/'],
    target_grammar_codes: ['TENSES_PRESENT_CONTINUOUS', 'COMPARATIVES_SUPERLATIVES'],
    expected_keywords: ['rush hour', 'crowded', 'commuters', 'downtown', 'evening', 'traffic', 'bustling'],
    expected_structure: ['A large group of people has gathered...', 'In the background, cars and buses are moving...', 'The atmosphere feels hurried...'],
    difficulty_level: 'HARD',
    cefr_level: 'B2',
  },
  {
    fileName: 'istockphoto-510725285-612x612.jpg',
    contextCode: 'BUS_STOP',
    contextPath: ['Transportation', 'Public Transit', 'Bus Stop'],
    title: 'Pedestrian with Bright Umbrella on Wet Sidewalk',
    title_vi: 'Người đi bộ với chiếc ô nổi bật trên vỉa hè ướt sũng',
    description: 'Describe the rainy day street scene with wet pavement reflections near the bus station.',
    description_vi: 'Miêu tả khung cảnh đường phố ngày mưa với bóng phản chiếu trên mặt đường ướt gần trạm xe.',
    prompt_text_en: 'Describe the rain reflections, the brightly colored umbrella, the pedestrian walking past, and the overall mood.',
    prompt_text_vi: 'Mô tả bóng phản chiếu của nước mưa, chiếc ô sáng màu, người đi bộ băng qua và tâm trạng chung.',
    target_phonetics: ['/br/', '/ʌ/', '/m/', '/b/'],
    target_grammar_codes: ['NOUN_PHRASES_BASIC', 'PREPOSITIONS_PLACE_TIME_BASIC'],
    expected_keywords: ['umbrella', 'pavement', 'reflections', 'puddles', 'rainy day', 'pedestrian', 'walking'],
    expected_structure: ['Holding a colorful umbrella...', 'Reflections are visible on the wet pavement...', 'Walking towards the bus shelter...'],
    difficulty_level: 'MEDIUM',
    cefr_level: 'B1',
  },
  {
    fileName: 'istockphoto-938041112-612x612.jpg',
    contextCode: 'BUS_STOP',
    contextPath: ['Transportation', 'Public Transit', 'Bus Stop'],
    title: 'Family Members Waiting Together at Neighborhood Stop',
    title_vi: 'Gia đình cùng nhau chờ xe tại điểm dừng khu dân cư',
    description: 'Describe the warm family interaction while waiting for public transportation.',
    description_vi: 'Miêu tả sự tương tác ấm áp giữa các thành viên gia đình trong lúc chờ phương tiện công cộng.',
    prompt_text_en: 'Describe the family group: their conversation, clothing, the child, and the peaceful residential neighborhood.',
    prompt_text_vi: 'Mô tả nhóm gia đình: cuộc trò chuyện, trang phục, đứa trẻ và khu phố dân cư thanh bình.',
    target_phonetics: ['/f/', '/m/', '/l/', '/tʃ/'],
    target_grammar_codes: ['TENSES_PRESENT_CONTINUOUS', 'MODAL_VERBS_DEDUCTION'],
    expected_keywords: ['family', 'child', 'parents', 'conversation', 'smiling', 'residential', 'together'],
    expected_structure: ['The family is standing together...', 'The mother appears to be talking to...', 'In the background, houses are...'],
    difficulty_level: 'EASY',
    cefr_level: 'A2',
  },
  {
    fileName: 'istockphoto-993661590-170667a.jpg',
    contextCode: 'BUS_STOP',
    contextPath: ['Transportation', 'Public Transit', 'Bus Stop'],
    title: 'Student with Backpack Standing near Bus Route Sign',
    title_vi: 'Sinh viên đeo ba lô đứng cạnh cột biển báo tuyến xe',
    description: 'Describe a university student ready for classes standing attentively by the bus stop pole.',
    description_vi: 'Miêu tả bạn sinh viên sẵn sàng đến lớp, đứng tập trung cạnh cột biển báo xe buýt.',
    prompt_text_en: 'Describe the student: their backpack, casual outfit, posture, and the clear morning daylight.',
    prompt_text_vi: 'Mô tả bạn sinh viên: ba lô đeo lưng, trang phục thường ngày, tư thế đứng và ánh sáng buổi sáng.',
    target_phonetics: ['/st/', '/b/', '/p/', '/k/'],
    target_grammar_codes: ['TENSES_PRESENT_CONTINUOUS', 'NOUN_PHRASES_BASIC'],
    expected_keywords: ['student', 'backpack', 'route sign', 'casual outfit', 'morning light', 'attentive'],
    expected_structure: ['A young student is carrying a backpack...', 'Standing beside the metal bus sign...', 'Looking in the direction of oncoming traffic...'],
    difficulty_level: 'EASY',
    cefr_level: 'A2',
  },
  {
    fileName: 'pngtree-passenger-caught-without-a-valid-ticket-during-bus-inspection-photo-image_36345648.jpg',
    contextCode: 'BUS_STOP',
    contextPath: ['Transportation', 'Public Transit', 'Bus Stop'],
    title: 'Transit Ticket Inspection inside City Bus',
    title_vi: 'Nhân viên soát vé kiểm tra vé hành khách trên xe buýt',
    description: 'Describe the interaction between the transit fare inspector in uniform and passengers inside the bus.',
    description_vi: 'Miêu tả tình huống kiểm tra vé giữa nhân viên soát vé mặc đồng phục và hành khách trên xe buýt.',
    prompt_text_en: 'Describe the inspection interaction: the officer in uniform, the handheld scanner, the passenger reactions, and the interior aisle.',
    prompt_text_vi: 'Mô tả hoạt động soát vé: nhân viên mặc đồng phục, máy quét cầm tay, phản ứng của hành khách và lối đi bên trong xe.',
    target_phonetics: ['/tʃ/', '/k/', '/sp/', '/v/'],
    target_grammar_codes: ['TENSES_PRESENT_CONTINUOUS', 'MODALS_ADVICE_OBLIGATION'],
    expected_keywords: ['ticket inspector', 'uniform', 'scanning', 'valid ticket', 'aisle', 'passengers', 'seated'],
    expected_structure: ['The transit inspector is holding a scanning device...', 'Asking passengers to show their tickets...', 'Inside the bus aisle...'],
    difficulty_level: 'HARD',
    cefr_level: 'B2',
  },

  // =========================================================================
  // CONTEXT 2: CAFE_SEATING_AREA (6 ẢNH)
  // =========================================================================
  {
    fileName: 'barista-serving-customers-inside-coffee-shop-coffee-shop-owner-handing-sealed-coffee-cup_629685-108469.jpg',
    contextCode: 'CAFE_SEATING_AREA',
    contextPath: ['Restaurant & Dining', 'Cafe', 'Cafe Seating Area'],
    title: 'Barista Handing Fresh Takeaway Coffee to Customer',
    title_vi: 'Nhân viên pha chế trao ly cà phê mang đi cho khách hàng',
    description: 'Describe the friendly service counter interaction between the smiling barista and a customer.',
    description_vi: 'Miêu tả tương tác phục vụ thân thiện tại quầy giữa nhân viên pha chế tươi cười và khách mua cà phê.',
    prompt_text_en: 'Describe the interaction across the counter: the barista apron, the paper coffee cup, the customer expression, and cafe machines.',
    prompt_text_vi: 'Mô tả tương tác tại quầy: tạp dề nhân viên, ly cà phê giấy, biểu cảm của khách và máy pha cà phê.',
    target_phonetics: ['/b/', '/s/', '/v/', '/k/'],
    target_grammar_codes: ['TENSES_PRESENT_CONTINUOUS', 'PREPOSITIONS_PLACE_TIME_BASIC'],
    expected_keywords: ['barista', 'apron', 'handing', 'takeaway cup', 'counter', 'espresso machine', 'smiling'],
    expected_structure: ['The barista is wearing an apron and handing...', 'Across the wooden counter...', 'In the background, coffee cups are displayed...'],
    difficulty_level: 'EASY',
    cefr_level: 'A2',
  },
  {
    fileName: 'DISH-Kartenzahlung-776x517.jpg',
    contextCode: 'CAFE_SEATING_AREA',
    contextPath: ['Restaurant & Dining', 'Cafe', 'Cafe Seating Area'],
    title: 'Contactless Card Payment at Cozy Dining Table',
    title_vi: 'Thanh toán thẻ không tiếp xúc tại bàn ăn ấm cúng',
    description: 'Describe a diner completing a modern digital payment using a wireless POS terminal at their table.',
    description_vi: 'Miêu tả khách ăn hoàn tất thanh toán điện tử bằng máy POS không dây ngay tại bàn.',
    prompt_text_en: 'Focus on the payment moment: the credit card, the handheld POS machine, the waiter holding the terminal, and table tableware.',
    prompt_text_vi: 'Tập trung vào lúc thanh toán: thẻ tín dụng, máy POS cầm tay, nhân viên giữ máy và đồ dùng trên bàn.',
    target_phonetics: ['/p/', '/t/', '/k/', '/dʒ/'],
    target_grammar_codes: ['TENSES_PRESENT_CONTINUOUS', 'NOUN_PHRASES_BASIC'],
    expected_keywords: ['contactless payment', 'POS terminal', 'credit card', 'waiter', 'receipt', 'table setting'],
    expected_structure: ['The customer is tapping a card on...', 'The server is holding a wireless payment device...', 'On the dining table...'],
    difficulty_level: 'MEDIUM',
    cefr_level: 'B1',
  },
  {
    fileName: 'ed67bb044ce65c9783a00d3465a9e99b.jpg',
    contextCode: 'CAFE_SEATING_AREA',
    contextPath: ['Restaurant & Dining', 'Cafe', 'Cafe Seating Area'],
    title: 'Artisanal Cafe Interior with Wooden Chairs and Pendant Lights',
    title_vi: 'Nội thất quán cà phê thủ công với ghế gỗ và đèn treo nghệ thuật',
    description: 'Describe the warm aesthetic of an empty, beautifully designed coffee shop with wood furnishings.',
    description_vi: 'Miêu tả phong cách bài trí ấm áp của quán cà phê với đồ gỗ tinh tế và đèn treo thả trần.',
    prompt_text_en: 'Describe the architectural elements: the wooden chairs, small round tables, hanging warm pendant lights, and polished floor.',
    prompt_text_vi: 'Mô tả các yếu tố bài trí: ghế gỗ, bàn tròn nhỏ, đèn thả ánh sáng vàng ấm và sàn nhà bóng sạch.',
    target_phonetics: ['/w/', '/tʃ/', '/p/', '/l/'],
    target_grammar_codes: ['NOUN_PHRASES_BASIC', 'PREPOSITIONS_PLACE_TIME_BASIC'],
    expected_keywords: ['interior design', 'wooden chairs', 'pendant lighting', 'round tables', 'warm atmosphere', 'cozy', 'empty'],
    expected_structure: ['The cafe features minimalist wooden furniture...', 'Hanging from the ceiling are warm lights...', 'Creating an inviting ambiance...'],
    difficulty_level: 'MEDIUM',
    cefr_level: 'B1',
  },
  {
    fileName: 'istockphoto-1318950018-612x612.jpg',
    contextCode: 'CAFE_SEATING_AREA',
    contextPath: ['Restaurant & Dining', 'Cafe', 'Cafe Seating Area'],
    title: 'Friends Enjoying Conversation and Pastries at Cafe Table',
    title_vi: 'Nhóm bạn vui vẻ trò chuyện và thưởng thức bánh tại bàn cà phê',
    description: 'Describe a cheerful gathering of friends chatting over iced coffees and sweet desserts.',
    description_vi: 'Miêu tả buổi gặp mặt vui vẻ của nhóm bạn đang trò chuyện bên ly cà phê đá và đĩa bánh ngọt.',
    prompt_text_en: 'Describe the social gathering: their facial expressions, laughter, drinks on the table, and the friendly ambiance.',
    prompt_text_vi: 'Mô tả buổi gặp gỡ: nét mặt, nụ cười, đồ uống trên bàn và bầu không khí thân tình.',
    target_phonetics: ['/fr/', '/l/', '/tʃ/', '/z/'],
    target_grammar_codes: ['TENSES_PRESENT_CONTINUOUS', 'MODAL_VERBS_DEDUCTION'],
    expected_keywords: ['friends', 'laughing', 'chatting', 'iced drinks', 'dessert', 'table', 'socializing'],
    expected_structure: ['A group of friends is sitting together...', 'They appear to be sharing an amusing story...', 'Several glasses and plates are placed on...'],
    difficulty_level: 'EASY',
    cefr_level: 'A2',
  },
  {
    fileName: 'istockphoto-1403040925-170667a.jpg',
    contextCode: 'CAFE_SEATING_AREA',
    contextPath: ['Restaurant & Dining', 'Cafe', 'Cafe Seating Area'],
    title: 'Remote Professional Working on Laptop in Quiet Corner',
    title_vi: 'Người làm việc từ xa đang gõ máy tính tại góc quán yên tĩnh',
    description: 'Describe a digital nomad focused on work with a laptop and a warm cup of latte.',
    description_vi: 'Miêu tả người làm việc tự do tập trung làm việc với máy tính xách tay và tách latte nóng.',
    prompt_text_en: 'Describe the remote work setup: the laptop screen, notebook, coffee cup, ergonomic posture, and quiet focus.',
    prompt_text_vi: 'Mô tả góc làm việc từ xa: màn hình laptop, cuốn sổ tay, ly cà phê, tư thế ngồi và sự tập trung.',
    target_phonetics: ['/r/', '/l/', '/t/', '/k/'],
    target_grammar_codes: ['TENSES_PRESENT_CONTINUOUS', 'GERUND_INFINITIVE_BASIC'],
    expected_keywords: ['laptop', 'remote work', 'typing', 'coffee mug', 'notebook', 'concentration', 'freelancer'],
    expected_structure: ['A professional is typing intently on a laptop...', 'Beside the computer sits a hot mug of coffee...', 'The setting provides a productive environment...'],
    difficulty_level: 'MEDIUM',
    cefr_level: 'B1',
  },
  {
    fileName: 'istockphoto-2012248188-170667a.jpg',
    contextCode: 'CAFE_SEATING_AREA',
    contextPath: ['Restaurant & Dining', 'Cafe', 'Cafe Seating Area'],
    title: 'Outdoor Sidewalk Cafe Terrace on Sunny Afternoon',
    title_vi: 'Khu bàn ngoài trời quán cà phê vỉa hè vào buổi chiều nắng đẹp',
    description: 'Describe the European-style outdoor sidewalk seating with parasols and patrons enjoying the fresh air.',
    description_vi: 'Miêu tả khu vực bàn ngoài trời phong cách châu Âu với dù che nắng và thực khách tận hưởng khí trời.',
    prompt_text_en: 'Describe the outdoor terrace: the umbrellas, small metallic tables, people sitting outside, and street life.',
    prompt_text_vi: 'Mô tả khu bàn ngoài trời: những chiếc dù che, bàn kim loại nhỏ, người ngồi hóng mát và nhịp sống phố xá.',
    target_phonetics: ['/s/', '/t/', '/dʒ/', '/z/'],
    target_grammar_codes: ['PREPOSITIONS_PLACE_TIME_BASIC', 'NOUN_PHRASES_BASIC'],
    expected_keywords: ['outdoor terrace', 'sidewalk cafe', 'parasol', 'patrons', 'sunny afternoon', 'pedestrians'],
    expected_structure: ['Tables are arranged along the sidewalk...', 'Customers are enjoying beverages under umbrellas...', 'In the background, people are walking by...'],
    difficulty_level: 'HARD',
    cefr_level: 'B2',
  },

  // =========================================================================
  // CONTEXT 3: GAS_STATION (6 ẢNH)
  // =========================================================================
  {
    fileName: '4e5c7a92bc6c2f01518a709c0d3ebfb3.jpg',
    contextCode: 'GAS_STATION',
    contextPath: ['Transportation', 'Vehicle Services', 'Gas Station'],
    title: 'Modern Highway Service Station Canopy and Fuel Dispensers',
    title_vi: 'Mái che trạm xăng cao tốc hiện đại và các trụ bơm nhiên liệu',
    description: 'Describe the illuminated canopy architecture and multiple fuel pump islands along the main road.',
    description_vi: 'Miêu tả kiến trúc mái che sáng đèn và các dãy trụ bơm nhiên liệu dọc theo trục đường chính.',
    prompt_text_en: 'Describe the structure: the large overhead canopy, digital price sign, fuel pumps, and paved refueling bays.',
    prompt_text_vi: 'Mô tả công trình: mái che lớn phía trên, bảng giá điện tử, các trụ bơm và làn xe tiếp nhiên liệu.',
    target_phonetics: ['/f/', '/p/', '/st/', '/dʒ/'],
    target_grammar_codes: ['NOUN_PHRASES_BASIC', 'PASSIVE_VOICE_BASIC'],
    expected_keywords: ['gas station', 'canopy', 'fuel dispensers', 'pumps', 'overhead roof', 'highway service'],
    expected_structure: ['The station is covered by a massive canopy...', 'Multiple fuel pumps are arranged in lanes...', 'In the background, a digital price display shows...'],
    difficulty_level: 'EASY',
    cefr_level: 'A2',
  },
  {
    fileName: 'istockphoto-1199673760-612x612.jpg',
    contextCode: 'GAS_STATION',
    contextPath: ['Transportation', 'Vehicle Services', 'Gas Station'],
    title: 'Driver Operating Fuel Pump Nozzle at Vehicle Gas Tank',
    title_vi: 'Tài xế đang cầm vòi bơm xăng nạp nhiên liệu cho ô tô',
    description: 'Describe a driver holding the black fuel nozzle and refilling the vehicle tank carefully.',
    description_vi: 'Miêu tả tài xế đang giữ vòi bơm và cẩn thận nạp xăng vào bình nhiên liệu ô tô.',
    prompt_text_en: 'Describe the refueling action: the person holding the pump handle, the fuel door, the hose, and the side of the car.',
    prompt_text_vi: 'Mô tả thao tác bơm xăng: người cầm cần bơm, nắp bình xăng mở, ống dây dẫn và hông xe ô tô.',
    target_phonetics: ['/f/', '/h/', '/n/', '/z/'],
    target_grammar_codes: ['TENSES_PRESENT_CONTINUOUS', 'PREPOSITIONS_PLACE_TIME_BASIC'],
    expected_keywords: ['refueling', 'fuel nozzle', 'gas tank', 'hose', 'driver', 'holding handle', 'automobile'],
    expected_structure: ['The driver is holding the fuel nozzle...', 'Inserted into the open vehicle gas tank...', 'Monitoring the digital meter...'],
    difficulty_level: 'MEDIUM',
    cefr_level: 'B1',
  },
  {
    fileName: 'istockphoto-1783732987-170667a.jpg',
    contextCode: 'GAS_STATION',
    contextPath: ['Transportation', 'Vehicle Services', 'Gas Station'],
    title: 'Vehicle Parked at Refueling Bay during Daytime',
    title_vi: 'Xe hơi đỗ tại làn tiếp nhiên liệu vào ban ngày',
    description: 'Describe a modern passenger vehicle parked cleanly parallel to the fuel dispensing unit.',
    description_vi: 'Miêu tả chiếc xe du lịch hiện đại đỗ thẳng hàng song song với trụ bơm nhiên liệu.',
    prompt_text_en: 'Describe the parked car, the clean concrete bay, the yellow safety bollards, and the pump display.',
    prompt_text_vi: 'Mô tả chiếc xe đang đỗ, sàn bê tông sạch sẽ, cọc an toàn màu vàng và màn hình hiển thị trụ bơm.',
    target_phonetics: ['/v/', '/k/', '/b/', '/l/'],
    target_grammar_codes: ['PASSIVE_VOICE_BASIC', 'PREPOSITIONS_PLACE_TIME_BASIC'],
    expected_keywords: ['parked', 'refueling bay', 'concrete', 'safety bollards', 'dispenser', 'automobile'],
    expected_structure: ['A car is parked parallel to the pump...', 'Next to the yellow protective barrier...', 'The scene appears quiet and organized...'],
    difficulty_level: 'EASY',
    cefr_level: 'A2',
  },
  {
    fileName: 'istockphoto-2198562567-170667a.jpg',
    contextCode: 'GAS_STATION',
    contextPath: ['Transportation', 'Vehicle Services', 'Gas Station'],
    title: 'Customer at Gas Station Convenience Store Cash Register',
    title_vi: 'Khách hàng thanh toán tại quầy thu ngân cửa hàng tiện lợi trạm xăng',
    description: 'Describe the transaction inside the petrol station convenience mart with snacks and drinks.',
    description_vi: 'Miêu tả giao dịch mua sắm bên trong cửa hàng tiện lợi của trạm xăng với đồ ăn nhẹ và nước ngọt.',
    prompt_text_en: 'Describe the store interior: the customer paying at the counter, the cashier, the snack shelves, and coffee machines.',
    prompt_text_vi: 'Mô tả bên trong cửa hàng: khách thanh toán tại quầy, thu ngân, các kệ đồ ăn nhẹ và máy pha đồ uống.',
    target_phonetics: ['/k/', '/ʃ/', '/tʃ/', '/s/'],
    target_grammar_codes: ['TENSES_PRESENT_CONTINUOUS', 'NOUN_PHRASES_BASIC'],
    expected_keywords: ['convenience store', 'cashier', 'counter', 'shelves', 'snacks', 'paying', 'beverages'],
    expected_structure: ['Inside the station mart, a customer is standing at the register...', 'The cashier is processing the transaction...', 'Shelves are stocked with snacks and drinks...'],
    difficulty_level: 'MEDIUM',
    cefr_level: 'B1',
  },
  {
    fileName: 'shutterstock_356294678_Fotor-16x9-1-1024x576.jpg',
    contextCode: 'GAS_STATION',
    contextPath: ['Transportation', 'Vehicle Services', 'Gas Station'],
    title: 'Busy Petrol Station with Multiple Vehicles Refueling Simultaneously',
    title_vi: 'Trạm xăng nhộn nhịp với nhiều phương tiện cùng tiếp nhiên liệu',
    description: 'Describe the active panoramic view of several cars lined up at different pump islands.',
    description_vi: 'Miêu tả toàn cảnh tấp nập của nhiều ô tô xếp hàng tại các đảo bơm nhiên liệu khác nhau.',
    prompt_text_en: 'Describe the busy activity: several automobiles at different pumps, drivers attending their vehicles, and movement.',
    prompt_text_vi: 'Mô tả hoạt động nhộn nhịp: nhiều ô tô tại các trụ khác nhau, tài xế tự phục vụ xe và sự chuyển động chung.',
    target_phonetics: ['/b/', '/z/', '/s/', '/tr/'],
    target_grammar_codes: ['TENSES_PRESENT_CONTINUOUS', 'QUANTIFIERS_SOME_ANY'],
    expected_keywords: ['multiple vehicles', 'busy station', 'fueling lanes', 'drivers', 'simultaneously', 'canopy'],
    expected_structure: ['Several cars are parked at different islands...', 'Drivers are attending to their vehicles...', 'Under the wide protective canopy...'],
    difficulty_level: 'HARD',
    cefr_level: 'B2',
  },
  {
    fileName: 'Woman-refueling-her-car-in-a-gas-station.jpg',
    contextCode: 'GAS_STATION',
    contextPath: ['Transportation', 'Vehicle Services', 'Gas Station'],
    title: 'Female Motorist Refueling SUV Car on Sunny Day',
    title_vi: 'Nữ tài xế tự bơm xăng cho chiếc xe SUV trong ngày nắng đẹp',
    description: 'Describe an independent female driver holding the pump nozzle and smiling as she refills her car.',
    description_vi: 'Miêu tả nữ tài xế tự tin cầm vòi bơm xăng và nạp nhiên liệu cho chiếc xe thể thao đa dụng của mình.',
    prompt_text_en: 'Describe the woman: her casual attire, posture holding the nozzle, the car exterior, and the sunny daytime lighting.',
    prompt_text_vi: 'Mô tả người phụ nữ: trang phục năng động, tư thế cầm vòi bơm, thân xe ô tô và ánh nắng ban ngày.',
    target_phonetics: ['/w/', '/m/', '/f/', '/s/'],
    target_grammar_codes: ['TENSES_PRESENT_CONTINUOUS', 'NOUN_PHRASES_BASIC'],
    expected_keywords: ['female driver', 'refueling', 'SUV car', 'fuel nozzle', 'casual clothes', 'sunny day', 'pumping gas'],
    expected_structure: ['A woman is holding the gas nozzle...', 'She is standing next to her SUV...', 'The bright sunlight illuminates the station...'],
    difficulty_level: 'EASY',
    cefr_level: 'A2',
  },
];

async function runSeed() {
  console.log('🚀 Starting Seed for 24 Context Images (DESCRIBE_PICTURE)...');

  // 2. Connect MongoDB Practice DB & Media DB
  const practiceUri = process.env.MONGODB_URI_PRACTICE;
  if (!practiceUri) {
    throw new Error('Missing MONGODB_URI_PRACTICE');
  }

  const practiceConn = await mongoose.createConnection(practiceUri).asPromise();

  const exercisesCol = practiceConn.collection('speaking_exercises');
  const contextsCol = practiceConn.collection('practice_contexts');
  const grammarCol = practiceConn.collection('grammar_knowledge');

  let successUploads = 0;
  let successMediaSaved = 0;
  let successInserts = 0;

  for (const item of PICTURE_EXERCISES) {
    const localFilePath = path.join(SOURCE_BASE_DIR, item.contextCode, item.fileName);
    if (!fs.existsSync(localFilePath)) {
      console.warn(`⚠️ File not found locally: ${localFilePath}`);
      continue;
    }

    // Determine extension & contentType
    const ext = path.extname(item.fileName).toLowerCase();
    const contentType = ext === '.png' ? 'image/png' : 'image/jpeg';

    // Relative storage key (R2 object key) & relative file path
    const cleanFileName = item.fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
    const fileBuffer = fs.readFileSync(localFilePath);

    let mediaId: string;
    try {
      const media = await storeMedia({ folder: 'practice/speaking/pictures/' + item.contextCode,
        filename: cleanFileName, mime_type: contentType, buffer: fileBuffer,
        metadata: { alt_text_en: item.title, alt_text_vi: item.title_vi } });
      mediaId = media.media_id;
      successUploads++; successMediaSaved++;
    } catch (error) { console.error('Media registration/upload failed', error); continue; }

    // 4. Tra cứu context_id từ practice_contexts
    let contextId: any = null;
    const foundCtx = await contextsCol.findOne({ code: item.contextCode });
    if (foundCtx) {
      contextId = foundCtx._id.toString();
    }

    // 5. Tra cứu grammar_knowledge_ids
    let grammarIds: string[] = [];
    if (item.target_grammar_codes && item.target_grammar_codes.length > 0) {
      const foundGrammars = await grammarCol
        .find({ code: { $in: item.target_grammar_codes } })
        .toArray();
      grammarIds = foundGrammars.map((g: any) => g._id.toString());
    }

    const tieredTimeLimits = {
      easy: {
        preparation_time_seconds: 60,
        response_time_seconds: 45,
        show_hints: true,
        max_record_attempts: 3,
      },
      medium: {
        preparation_time_seconds: 45,
        response_time_seconds: 45,
        show_hints: true,
        max_record_attempts: 2,
      },
      hard: {
        preparation_time_seconds: 20,
        response_time_seconds: 30,
        show_hints: false,
        max_record_attempts: 1,
      },
    };

    const rubric = {
      pronunciation: 25,
      fluency: 25,
      vocabulary: 25,
      grammar: 15,
      coherence: 10,
    };

    // 6. Lưu SpeakingExercise trong practice_db:
    // CHÚ Ý QUAN TRỌNG: prompt_media_id chỉ lưu ID của media (ObjectId string),
    // KHÔNG lưu link full hay đường dẫn trực tiếp!
    const exercisePayload = {
      title: item.title,
      title_vi: item.title_vi,
      description: item.description,
      description_vi: item.description_vi,
      domain: 'SPEAKING',
      exercise_type: 'DESCRIBE_PICTURE',
      context_id: contextId,
      context_path: item.contextPath,
      prompt_media_id: mediaId, // <-- LƯU MEDIA ID!
      prompt_text_en: item.prompt_text_en,
      prompt_text_vi: item.prompt_text_vi,
      target_lexical_item_ids: [],
      target_phonetics_knowledge_ids: item.target_phonetics,
      target_grammar_knowledge_ids: grammarIds,
      expected_keywords: item.expected_keywords,
      expected_structure: item.expected_structure,
      tiered_time_limits: tieredTimeLimits,
      rubric: rubric,
      max_score: 10,
      preparation_time_seconds: 45,
      response_time_seconds: 45,
      difficulty_level: item.difficulty_level,
      cefr_level: item.cefr_level,
      estimated_minutes: 3,
      status: 'PUBLISHED',
      isDeleted: false,
      updated_at: new Date(),
    };

    const existing = await exercisesCol.findOne({ title: item.title, domain: 'SPEAKING' });
    if (existing) {
      await exercisesCol.updateOne({ _id: existing._id }, { $set: exercisePayload });
      console.log(`  ➕ [Speaking DB Updated] "${item.title}" with media_id: ${mediaId}`);
    } else {
      await exercisesCol.insertOne({
        ...exercisePayload,
        total_attempts: 0,
        avg_score: 0,
        created_at: new Date(),
      });
      console.log(`  ➕ [Speaking DB Created] "${item.title}" with media_id: ${mediaId}`);
    }
    successInserts++;
  }

  await practiceConn.close();
  console.log(`\n🎉 Finished! Uploaded: ${successUploads}/24 to R2, Media DB: ${successMediaSaved}/24, Speaking DB: ${successInserts}/24.`);
}

runSeed().catch((err) => {
  console.error('Fatal error during seed:', err);
  process.exit(1);
});
