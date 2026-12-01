export interface RawUrbanThreadProductSeed {
  id: string;
  slug: string;
  name: string;
  sku: string;
  brand: string;
  category: string;
  price: number;
  regularPrice: number;
  stock: number;
  weight: string;
  images: [string, string, string];
  shortDescription: string;
  description: string;
  tags: string[];
  specifications: Record<string, string>;
  soldCount: number;
  sampleReviews: Array<{
    rating: number;
    reviewerName: string;
    text: string;
    daysAgo: number;
    helpfulCount: number;
  }>;
}

export const RAW_URBAN_THREAD_PRODUCTS: RawUrbanThreadProductSeed[] = [
  {
    id: 'fashion-prod-001',
    slug: 'thursday-racer-lambskin-leather-moto-jacket-tobacco',
    name: 'Thursday Boots Racer Lambskin Leather Moto Jacket (Tobacco)',
    sku: 'UT-TB-RACER-TOB',
    brand: 'Thursday Boots',
    category: 'Jackets & Outerwear',
    price: 945,
    regularPrice: 1290,
    stock: 14,
    weight: '1150g',
    images: [
      'https://cdn.shopify.com/s/files/1/0419/1525/files/1024x1024-Mens-RacerJacket-Tobacco-032624-1_1dc712b2-eb53-4386-9996-9523cf84a9b3.jpg',
      'https://cdn.shopify.com/s/files/1/0419/1525/files/1024x1024-Racer-Tobacco-032634-2_f17dffa7-0a09-4868-af04-25968eb33cbe.jpg',
      'https://cdn.shopify.com/s/files/1/0419/1525/files/1024x1024-Mens-RacerJacket-Tobacco-032624-3_9c14ecd0-1da9-415f-a489-c88b0d0f1534.jpg',
    ],
    shortDescription:
      'Clean cafe-racer moto silhouette crafted from supple vegetable-tanned lambskin leather with stand snap collar, dual chest zip pockets, and satin twill lining.',
    description: `Tailored with a minimalist cafe-racer silhouette, the Thursday Boots Racer Leather Moto Jacket pairs rich Tobacco-toned lambskin leather with clean architectural seaming. Its fitted yet comfortable cut layers smoothly over crewnecks, Oxford shirts, or lightweight knitwear for evening outings and cooler weather.

Finished with durable gunmetal YKK zippers, snap-tab mandarin collar, zippered sleeve gussets, and two interior slip pockets, every stitch is reinforced for multi-season longevity while the natural grain develops individualized patina over time.

Key Highlights:
• Full-Grain Vegetable-Tanned Lambskin Leather in Rich Tobacco Finish
• Mandarin Stand Collar with Metal Snap Closure & Articulated Back Yoke
• Heavy-Duty Gunmetal YKK Zippers on Front Placket, Chest & Hand Pockets
• Smooth Breathable Polyester Twill Interior Lining with Two Inner Pockets`,
    tags: ['leather jacket', 'cafe racer', 'moto jacket', 'mens outerwear', 'tobacco leather'],
    specifications: {
      Material: '100% Genuine Lambskin Leather',
      Lining: 'Smooth Satin Polyester Twill',
      Collar: 'Stand Snap Cafe-Racer Collar',
      Closure: 'Heavy-Duty YKK Metal Zipper',
      Pockets: '2 Chest Zip, 2 Side Welt, 2 Interior',
      Fit: 'Tailored Slim-Regular Fit',
      Care: 'Specialist Leather Clean Only',
      Color: 'Tobacco Brown',
    },
    soldCount: 42,
    sampleReviews: [
      { rating: 5, reviewerName: 'Tahmidul Islam', text: 'Tobacco leather tone looks rich under daylight and the lambskin feels soft straight out of the box.', daysAgo: 2, helpfulCount: 11 },
      { rating: 5, reviewerName: 'Sajidul Haque', text: 'Shoulder seam and chest zipper alignment give a sharp tailored silhouette without restricting arm reach.', daysAgo: 4, helpfulCount: 8 },
      { rating: 5, reviewerName: 'Mahadi Hasan', text: 'Zippers glide smoothly without catching and interior pockets easily hold a tall smartphone.', daysAgo: 6, helpfulCount: 7 },
      { rating: 4, reviewerName: 'Rezaul Karim', text: 'Slight natural grain variation across the sleeves proves it is genuine hide rather than coated vinyl.', daysAgo: 9, helpfulCount: 5 },
      { rating: 5, reviewerName: 'Nafis Chowdhury', text: 'Snap collar stays neat unbuttoned and shields neck chill cleanly when zipped to the chin.', daysAgo: 11, helpfulCount: 6 },
      { rating: 5, reviewerName: 'Asaduzzaman Noor', text: 'Weight feels substantial for evening rides while remaining light enough for casual dinners.', daysAgo: 13, helpfulCount: 4 },
      { rating: 5, reviewerName: 'Fariha Tabassum', text: 'Bought for my brother and the tobacco brown shade pairs nicely with dark indigo jeans.', daysAgo: 16, helpfulCount: 5 },
      { rating: 4, reviewerName: 'Tariq Mahmud', text: 'Sleeves break in quickly along the elbows after just two or three wears.', daysAgo: 18, helpfulCount: 3 },
      { rating: 5, reviewerName: 'Shafqat Ahmed', text: 'Clean seam finishing with zero loose threads around the cuff gussets.', daysAgo: 21, helpfulCount: 4 },
      { rating: 5, reviewerName: 'Imran Hossain', text: 'Matt twill lining breathes comfortably even worn over an Oxford shirt indoors.', daysAgo: 23, helpfulCount: 6 },
      { rating: 5, reviewerName: 'Zubayer Rahman', text: 'Minimal branding keeps the jacket timeless enough for both smart-casual and weekend outfits.', daysAgo: 25, helpfulCount: 3 },
      { rating: 4, reviewerName: 'Monirul Alam', text: 'Fits true to chest size—ordered my usual medium and layering a thin knit works fine.', daysAgo: 27, helpfulCount: 4 },
      { rating: 5, reviewerName: 'Kamrul Hasan', text: 'Back shoulder panels sit flat and structured even after hanging in luggage.', daysAgo: 28, helpfulCount: 5 },
      { rating: 5, reviewerName: 'Rashedul Bari', text: 'Gunmetal hardware complements the warm brown shade without looking overly flashy.', daysAgo: 30, helpfulCount: 4 },
    ],
  },
  {
    id: 'fashion-prod-002',
    slug: 'thursday-captain-lace-up-leather-boots-burnt-copper',
    name: 'Thursday Boots Captain Lace-Up Leather Boots (Burnt Copper)',
    sku: 'UT-TB-CPT-COP',
    brand: 'Thursday Boots',
    category: 'Footwear',
    price: 910,
    regularPrice: 1180,
    stock: 18,
    weight: '1380g',
    images: [
      'https://cdn.shopify.com/s/files/1/0419/1525/files/1024x1024-Mens-Captain-BurntCopper-051724-3.4_366b4867-1ed5-418a-ac84-47c1da862aef.jpg',
      'https://cdn.shopify.com/s/files/1/0419/1525/files/1024x1024-Mens-Captain-BurntCopper-051724-Side_70224b5c-3ae1-4925-aa77-5a2404269704.jpg',
      'https://cdn.shopify.com/s/files/1/0419/1525/files/1024x1024-Mens-Captain-BurntCopper-051724-Rear_7c02408e-b10e-4f03-aa37-a8b056b5b7b0.jpg',
    ],
    shortDescription:
      'Cap-toe lace-up heritage boots in oiled Burnt Copper leather with storm welt construction, brass speed hooks, cork midsole, and studded rubber outsole.',
    description: `Engineered to bridge rugged outdoor resilience and refined urban styling, the Captain Lace-Up Leather Boot pairs pull-up Burnt Copper full-grain leather with classic cap-toe brogue proportions. A 360-degree Goodyear-style stitched storm welt seals out puddles while making future resoling straightforward.

Inside, a supple glove-leather lining meets a cork-filled bed that gradually molds to your footprint, supported by studded high-traction rubber outsoles that grip wet pavement without bulky lugs.

Key Highlights:
• Water-Resistant Pull-Up Leather Upper with Signature Cap-Toe Profile
• Quick-Lace Top Brass Speed Hooks & Waxed Flat Cotton Laces
• Shock-Absorbing Cork Bed & Full Glove-Leather Interior Lining
• Low-Profile Studded Rubber Outsole Built for City Rain & Cobblestones`,
    tags: ['leather boots', 'cap toe boots', 'lace up boots', 'mens footwear', 'heritage boots'],
    specifications: {
      Upper: 'Full-Grain Oiled Leather (Burnt Copper)',
      Lining: 'Breathable Calfskin Glove Leather',
      Construction: 'Storm-Welted Stitched Sole',
      Midsole: 'Cork Footbed with Steel Shank',
      Outsole: 'Studded High-Density Rubber',
      Hardware: '4 Eyelets + 3 Quick-Lace Speed Hooks',
      ShaftHeight: '6 Inches',
      Color: 'Burnt Copper',
    },
    soldCount: 68,
    sampleReviews: [
      { rating: 5, reviewerName: 'Arifuzzaman Khan', text: 'Rich pull-up leather shifts to warm copper creases along the vamp on the very first walk.', daysAgo: 1, helpfulCount: 14 },
      { rating: 5, reviewerName: 'Tanvir Ahmed', text: 'Speed hooks make lacing up every morning take less than ten seconds.', daysAgo: 3, helpfulCount: 9 },
      { rating: 5, reviewerName: 'Sabbir Rahman', text: 'Studded sole gives steady grip on slick tiles without looking chunky under slim chinos.', daysAgo: 5, helpfulCount: 7 },
      { rating: 4, reviewerName: 'Shakib Al Mamun', text: 'Toe box needed only two short walks to soften cleanly across the instep.', daysAgo: 7, helpfulCount: 6 },
      { rating: 5, reviewerName: 'Nayeem Siddiqui', text: 'Glove-leather interior feels smooth against thicker wool socks all day.', daysAgo: 9, helpfulCount: 5 },
      { rating: 5, reviewerName: 'Mizanur Chowdhury', text: 'Waxed laces stay knotted tightly throughout nine-hour studio shifts.', daysAgo: 11, helpfulCount: 4 },
      { rating: 5, reviewerName: 'Foysal Mahmud', text: 'Storm welt stitching runs clean and uniform all around the heel counter.', daysAgo: 12, helpfulCount: 8 },
      { rating: 4, reviewerName: 'Rayhan Uddin', text: 'Pair looks equally sharp cuffed with dark selvedge denim or khaki twill trousers.', daysAgo: 14, helpfulCount: 5 },
      { rating: 5, reviewerName: 'Jubayer Hossain', text: 'Cork bed molds nicely under the arch by week two of daily wear.', daysAgo: 16, helpfulCount: 6 },
      { rating: 5, reviewerName: 'Ehsanul Kabir', text: 'Minimal scuffing wipes away effortlessly just by rubbing lightly with a horsehair brush.', daysAgo: 18, helpfulCount: 7 },
      { rating: 5, reviewerName: 'Saiful Islam', text: 'Heel height feels balanced for city walking with zero back-heel slipping.', daysAgo: 19, helpfulCount: 3 },
      { rating: 5, reviewerName: 'Anisur Rahman', text: 'Heavy-duty eyelets show solid brass backing and tight clinching inside.', daysAgo: 21, helpfulCount: 4 },
      { rating: 4, reviewerName: 'Mehedi Hasan', text: 'Sleek cap-toe proportion dresses up easily for semi-formal client meetings.', daysAgo: 23, helpfulCount: 5 },
      { rating: 5, reviewerName: 'Rakibul Alam', text: 'Rain drops bead straight off the oiled leather toe cap.', daysAgo: 24, helpfulCount: 6 },
      { rating: 5, reviewerName: 'Noman Chowdhury', text: 'True sneaker half-size down fit gives snug support without pinching toes.', daysAgo: 26, helpfulCount: 4 },
      { rating: 5, reviewerName: 'Tanjim Ahmed', text: 'Solid welt construction makes this boot feel like a multi-year wardrobe anchor.', daysAgo: 27, helpfulCount: 5 },
      { rating: 4, reviewerName: 'Rohan Kar', text: 'Packaging included protective felt dividers so the uppers arrived scratch-free.', daysAgo: 28, helpfulCount: 3 },
      { rating: 5, reviewerName: 'Sohel Rana', text: 'Arch support outshines flat canvas sneakers for long standing commutes.', daysAgo: 29, helpfulCount: 4 },
      { rating: 5, reviewerName: 'Parvez Hossain', text: 'Clean rear backstay seam keeps the silhouette streamlined.', daysAgo: 30, helpfulCount: 3 },
    ],
  },
  {
    id: 'fashion-prod-003',
    slug: 'rains-longer-waterproof-hooded-trench-raincoat-black',
    name: 'Rains Longer Waterproof Hooded Trench Raincoat (Matte Black)',
    sku: 'UT-RN-LONG-BLK',
    brand: 'Rains',
    category: 'Jackets & Outerwear',
    price: 875,
    regularPrice: 1120,
    stock: 21,
    weight: '540g',
    images: [
      'https://cdn.shopify.com/s/files/1/0828/6178/5328/files/rains_longer_jacket_w3_black_rainwear_men_1_7fd77c17-e329-464f-aad7-88249e24772f.jpg?width=900',
      'https://cdn.shopify.com/s/files/1/0828/6178/5328/files/rains_longer_jacket_w3_black_rainwear_pack_1_11f7aa3e-2b25-45a6-8fdd-40c8b251fb54.jpg?width=900',
      'https://cdn.shopify.com/s/files/1/0828/6178/5328/files/rains_longer_jacket_w3_black_rainwear_men_2_d6c346e3-583d-4edb-ad96-36095bdfa9e8.jpg?width=900',
    ],
    shortDescription:
      'Extended knee-length minimalist waterproof coat crafted from matte PU-coated signature fabric with ultrasonically welded seams and drawstring storm hood.',
    description: `Designed for heavy downpours and breezy commutes, the Rains Longer Waterproof Hooded Raincoat offers extended thigh coverage in a clean Scandinavian matte-black drape. Its signature polyurethane shell protects against 4000mm water column pressure while remaining remarkably lightweight and packable.

Ultrasonically welded seams prevent moisture seepage through stitch holes, while underarm ventilation eyelets and a concealed back storm yoke maintain airflow during brisk walks. Finished with snap-placket front fastening, adjustable cuff snaps, and slant welt pockets.

Key Highlights:
• Signature Matte Waterproof Polyurethane Shell (W3 Water Protection)
• Ultrasonically Welded Seams Prevent Leaks During Heavy Monsoon Rain
• Drawstring Hood with Built-In Structured Cap Visor
• Hidden Back Yoke Vents & Underarm Eyelets for Breathable Comfort`,
    tags: ['raincoat', 'trench coat', 'waterproof jacket', 'rains', 'monsoon outerwear'],
    specifications: {
      Shell: '100% Polyester with Polyurethane Coating',
      WaterproofRating: 'W3 (5000mm Water Column Resistance)',
      Seams: 'Ultrasonically Welded Waterproof Construction',
      Length: 'Extended Below-Hip / Knee Drape',
      Hood: 'Adjustable Drawstring with Built-In Peak Cap',
      Ventilation: 'Back Storm Shield & Underarm Eyelets',
      Hardware: 'Matte Snap Buttons & Fishtail Drawcord',
      Color: 'Matte Black',
    },
    soldCount: 31,
    sampleReviews: [
      { rating: 5, reviewerName: 'Samira Rahman', text: 'Extended length keeps trousers dry when walking across puddles during sudden monsoon showers.', daysAgo: 3, helpfulCount: 10 },
      { rating: 5, reviewerName: 'Zarif Mahmud', text: 'Matte finish looks like a sharp tailored trench rather than noisy plastic rain gear.', daysAgo: 6, helpfulCount: 7 },
      { rating: 4, reviewerName: 'Farhana Yasmin', text: 'Cap-billed hood shields eyeglasses cleanly from sideways wind and drizzle.', daysAgo: 10, helpfulCount: 6 },
      { rating: 5, reviewerName: 'Kazi Ashraful', text: 'Back storm flap vents noticeably cut down humidity when power-walking to the metro.', daysAgo: 14, helpfulCount: 5 },
      { rating: 5, reviewerName: 'Nadia Islam', text: 'Snap cuffs tighten neatly over gloves or sweaters without snagging sleeves.', daysAgo: 18, helpfulCount: 4 },
      { rating: 5, reviewerName: 'Hasibul Karim', text: 'Packs flat inside a 20L backpack without wrinkling once hung back up.', daysAgo: 22, helpfulCount: 5 },
      { rating: 4, reviewerName: 'Tasnuba Haque', text: 'Oversized unisex drape fits smoothly over light blazers on office days.', daysAgo: 26, helpfulCount: 3 },
      { rating: 5, reviewerName: 'Miraz Ahmed', text: 'Welded side pocket flaps keep phone screens dry even in steady rain.', daysAgo: 29, helpfulCount: 4 },
    ],
  },
  {
    id: 'fashion-prod-004',
    slug: 'thursday-premier-low-top-leather-sneakers-crisp-white',
    name: 'Thursday Boots Premier Low-Top Nappa Leather Sneakers (Crisp White)',
    sku: 'UT-TB-SNK-WHT',
    brand: 'Thursday Boots',
    category: 'Footwear',
    price: 840,
    regularPrice: 1050,
    stock: 25,
    weight: '890g',
    images: [
      'https://cdn.shopify.com/s/files/1/0419/1525/files/1024x1024-Men-Premier-LowTop-White-BlindEyelets-121423-3.4_2_3615bf9d-be8c-4f08-a54e-f6a5b91208ca.jpg',
      'https://cdn.shopify.com/s/files/1/0419/1525/files/1024x1024-Men-Premier-LowTop-White-BlindEyelets-121423-Side_2_15353dce-c14e-47c9-a7f6-d6aef16f5ff5.jpg',
      'https://cdn.shopify.com/s/files/1/0419/1525/files/1024x1024-Men-Premier-LowTop-White-BlindEyelets-121423-Flatlay1_3_19c046cf-c78b-4382-a8e9-4934622371bb.jpg',
    ],
    shortDescription:
      'Minimalist blind-eyelet court sneakers handcrafted in full-grain Italian Nappa leather with supple lambskin lining, cushioned foam insole, and stitched cup sole.',
    description: `Elevated minimalist court styling meets all-day walking comfort in the Premier Low-Top Nappa Leather Sneakers. Cut from smooth full-grain white Italian Nappa leather with concealed blind eyelets, the clean upper pairs seamlessly with tailored trousers, chinos, and weekend denim alike.

Inside, butter-soft lambskin lining reduces heel friction while shock-absorbing dual-density polyurethane footbeds maintain bounce across long walks. Dual sidewall stitching anchors the upper securely to the custom-molded white rubber cupsole.

Key Highlights:
• Supple Full-Grain White Nappa Leather Upper with Concealed Blind Eyelets
• Soft Breathable Calfskin Interior Lining & Padded Ankle Collar
• Contoured Dual-Density Foam Insole with Removable Arch Cushion
• Sidewall-Stitched Natural Rubber Cupsole for Long-Term Durability`,
    tags: ['white sneakers', 'leather sneakers', 'court shoes', 'minimalist sneakers', 'casual footwear'],
    specifications: {
      Upper: 'Full-Grain Italian Nappa Leather',
      Lining: 'Soft Vachetta Leather & Padded Tongue',
      Insole: 'Dual-Density Shock-Absorbing Cushion',
      Outsole: 'Sidewall-Stitched Rubber Cupsole',
      Eyelets: 'Minimalist Blind Eyelets',
      Laces: '100% Flat Waxed Cotton Laces',
      Fit: 'True to Standard US/EU Sneaker Size',
      Color: 'Crisp White',
    },
    soldCount: 79,
    sampleReviews: [
      { rating: 5, reviewerName: 'Zayed Hossain', text: 'Full leather interior feels luxuriously smooth even when worn with no-show socks.', daysAgo: 2, helpfulCount: 12 },
      { rating: 5, reviewerName: 'Rafiqul Islam', text: 'Blind eyelets give these a super clean smart-casual finish under navy chinos.', daysAgo: 4, helpfulCount: 9 },
      { rating: 5, reviewerName: 'Tasnim Akter', text: 'Stitched rubber cupsole stays quiet on wood and marble office floors.', daysAgo: 6, helpfulCount: 6 },
      { rating: 4, reviewerName: 'Ahsan Habib', text: 'Smooth Nappa leather wipes clean effortlessly with a damp microfiber cloth after rainy walks.', daysAgo: 8, helpfulCount: 7 },
      { rating: 5, reviewerName: 'Nadia Karim', text: 'Padded collar cushions the Achilles right away with zero heel blistering.', daysAgo: 10, helpfulCount: 5 },
      { rating: 5, reviewerName: 'Shadman Kabir', text: 'Dual-density insole keeps feet fresh after seven hours of airport walking.', daysAgo: 12, helpfulCount: 8 },
      { rating: 5, reviewerName: 'Sumaiya Jahan', text: 'Zero loud logos makes this pair blend easily with linen suits and denim alike.', daysAgo: 14, helpfulCount: 4 },
      { rating: 4, reviewerName: 'Farhan Sadik', text: 'Low-cut toe silhouette looks sleek rather than bulbous.', daysAgo: 16, helpfulCount: 5 },
      { rating: 5, reviewerName: 'Kawsar Mahmud', text: 'Included crisp spare cotton laces stay flat without curling at the tips.', daysAgo: 18, helpfulCount: 3 },
      { rating: 5, reviewerName: 'Tanjila Noor', text: 'Sidewall stitching runs flush around the perimeter with neat tension.', daysAgo: 20, helpfulCount: 4 },
      { rating: 5, reviewerName: 'Irfan Chowdhury', text: 'Slightly rounded almond toe gives comfortable forefoot spread.', daysAgo: 22, helpfulCount: 5 },
      { rating: 4, reviewerName: 'Moushomi Das', text: 'True to size—fitted snug initially and relaxed pleasantly in two days.', daysAgo: 24, helpfulCount: 3 },
      { rating: 5, reviewerName: 'Tariqul Bari', text: 'Sole traction pattern grips smooth tile stairs securely.', daysAgo: 26, helpfulCount: 6 },
      { rating: 5, reviewerName: 'Sadia Afrin', text: 'Minimal leather smell and crisp white hue matches every seasonal capsule piece.', daysAgo: 28, helpfulCount: 4 },
      { rating: 5, reviewerName: 'Nabil Hasan', text: 'Tongue stays centered all day without drifting off to the side.', daysAgo: 29, helpfulCount: 3 },
      { rating: 5, reviewerName: 'Rashed Khan', text: 'Hands down the cleanest everyday white sneaker silhouette at this price point.', daysAgo: 30, helpfulCount: 5 },
    ],
  },
  {
    id: 'fashion-prod-005',
    slug: 'rains-hilo-waterproof-weekend-travel-duffel-bag-beige',
    name: 'Rains Hilo Waterproof Weekend Travel Duffel Bag (Sand Beige)',
    sku: 'UT-RN-HILO-BEG',
    brand: 'Rains',
    category: 'Bags & Backpacks',
    price: 795,
    regularPrice: 990,
    stock: 19,
    weight: '780g',
    images: [
      'https://cdn.shopify.com/s/files/1/0828/6178/5328/files/rains_hilo_weekend_bag_large_beige_everyday_men_1_b5840428-9d6e-438a-888c-6cb02f5ed52a.jpg?width=900',
      'https://cdn.shopify.com/s/files/1/0828/6178/5328/files/rains_hilo_weekend_bag_large_beige_everyday_women_1_bf05d485-6538-42d9-ae31-f9184ba9503d.jpg?width=900',
      'https://cdn.shopify.com/s/files/1/0828/6178/5328/files/rains_hilo_weekend_bag_large_beige_everyday_pack_2_6c3f8361-33f8-4a20-bc4f-538d3a8c4407.jpg?width=900',
    ],
    shortDescription:
      'Clean architectural 36L waterproof travel weekender bag featuring full-length coated zip opening, side compression straps, webbing carry handles, and detachable shoulder strap.',
    description: `Built for three-day getaways, gym sessions, and carry-on flights, the Rains Hilo Weekend Bag delivers clean boxy capacity inside a weatherproof matte Sand Beige shell. Its signature coated fabric repels rain and terminal splashes while wiping clean in seconds.

Unzip the full-length waterproof main zipper to pack clothing cubes, footwear pouches, and toiletries cleanly without digging through a narrow opening. Exterior side compression straps cinch the silhouette down when carrying lighter loads, complemented by reinforced webbing handles and a detachable crossbody strap.

Key Highlights:
• Generous 36-Liter Single Main Compartment with Wide Full-Length Zip Opening
• Water-Repellent Matte Polyurethane Coated Fabric (W3 Rating)
• Side Compression Straps & Wraparound Reinforced Webbing Handles
• Detachable Padded Webbing Shoulder Strap for Hands-Free Transit`,
    tags: ['duffel bag', 'weekender bag', 'travel bag', 'waterproof bag', 'carry on luggage'],
    specifications: {
      Material: '100% Polyester with Matte PU Waterproof Coating',
      Capacity: '36 Liters (52 × 27 × 26 cm)',
      WaterproofRating: 'W3 (8000mm Coated Zip & Fabric)',
      Closure: 'Coated Tonal Full-Length Main Zipper',
      Straps: 'Detachable Shoulder Strap + Dual Webbing Handles',
      Compression: 'Side Buckle Compression Straps',
      CabinFriendly: 'Overhead & Under-Seat Compliant',
      Color: 'Sand Beige',
    },
    soldCount: 37,
    sampleReviews: [
      { rating: 5, reviewerName: 'Nusrat Jahan', text: 'Easily packs three days of linen shirts, sneakers, and a wash kit while fitting overhead bins.', daysAgo: 2, helpfulCount: 9 },
      { rating: 5, reviewerName: 'Imtiaz Chowdhury', text: 'Matte sand color looks sharp and any airport dust wipes off smoothly with tissue.', daysAgo: 5, helpfulCount: 7 },
      { rating: 5, reviewerName: 'Ruhul Amin', text: 'Full-length top zipper folds wide open so packing cubes sit neat without crinkling.', daysAgo: 9, helpfulCount: 6 },
      { rating: 4, reviewerName: 'Saima Sultana', text: 'Side compression buckles pull the corners tight when traveling light for one night.', daysAgo: 13, helpfulCount: 5 },
      { rating: 5, reviewerName: 'Fahim Morshed', text: 'Detachable shoulder strap clips feel hefty and never twist while rushing for trains.', daysAgo: 17, helpfulCount: 4 },
      { rating: 5, reviewerName: 'Zakia Parvin', text: 'Stayed completely dry inside after resting on a damp bus-stop platform.', daysAgo: 20, helpfulCount: 6 },
      { rating: 5, reviewerName: 'Tarek Aziz', text: 'Lightweight empty body leaves maximum weight allowance for clothing.', daysAgo: 23, helpfulCount: 3 },
      { rating: 4, reviewerName: 'Maliha Rahman', text: 'Boxy structured sides stand upright neatly while loading at home.', daysAgo: 25, helpfulCount: 4 },
      { rating: 5, reviewerName: 'Sohag Mia', text: 'Wraparound handle stitching feels solid under heavy winter knitwear loads.', daysAgo: 27, helpfulCount: 5 },
      { rating: 5, reviewerName: 'Anika Hossain', text: 'Used it for a weekend hill trip and the zipper pull glided cleanly every time.', daysAgo: 29, helpfulCount: 3 },
      { rating: 5, reviewerName: 'Hasibul Alam', text: 'Minimal Scandinavian styling works equally well for gym visits and boutique hotels.', daysAgo: 30, helpfulCount: 4 },
    ],
  },
  {
    id: 'fashion-prod-006',
    slug: 'thursday-penny-slip-on-leather-loafers-chestnut',
    name: 'Thursday Boots Penny Slip-On Leather Loafers (Chestnut Brown)',
    sku: 'UT-TB-PNY-CHS',
    brand: 'Thursday Boots',
    category: 'Footwear',
    price: 760,
    regularPrice: 940,
    stock: 16,
    weight: '940g',
    images: [
      'https://cdn.shopify.com/s/files/1/0419/1525/files/01-1024x1024-Men-Penny-Chestnut-100626-3.4.jpg',
      'https://cdn.shopify.com/s/files/1/0419/1525/files/05-1024x1024-Men-Penny-Chestnut-100626-Side.jpg',
      'https://cdn.shopify.com/s/files/1/0419/1525/files/02-1024x1024-Men-Penny-Chestnut-100626-Flatlay1.jpg',
    ],
    shortDescription:
      'Hand-lasted classic penny loafers in burnished Chestnut full-grain leather with hand-sewn apron moc stitching, leather insole, and grippy stacked rubber-lugged heel.',
    description: `Refined enough for tailored linen trousers yet effortless enough for cuffed selvedge denim, the Thursday Penny Loafer blends hand-sewn moc-toe tradition with modern everyday cushioning. Its burnished Chestnut full-grain calfskin upper features the iconic diamond-cut keeper strap across the vamp.

Built over a custom-contoured slip-on last so the heel hugs securely without heel-slip, the leather-lined interior sits atop a Poron-cushioned cork midsole and low-profile weatherproof outsole for confident footing indoors and outdoors.

Key Highlights:
• Full-Grain Burnished Chestnut Calfskin Leather Upper with Hand-Sewn Apron Stitch
• Traditional Cutout Penny Keeper Strap Over Contoured Slip-On Vamp
• Supple Glove-Leather Lining & Shock-Absorbing Cork Footbed
• Flexible Stitched Rubber-Inserted Outsole with Low Stacked Dress Heel`,
    tags: ['penny loafers', 'leather loafers', 'slip on dress shoes', 'mens shoes', 'smart casual'],
    specifications: {
      Upper: 'Full-Grain Chestnut Calfskin Leather',
      Lining: 'Full Soft Leather Interior',
      Construction: 'Hand-Sewn Apron Moc + Stitched Sole',
      Footbed: 'Poron & Cork Comfort Cushion',
      Outsole: 'Low-Profile Weatherproof Rubber Sole',
      Style: 'Classic Slip-On Penny Loafer',
      Last: 'Contoured Snug Heel-Lock Last',
      Color: 'Chestnut Brown',
    },
    soldCount: 29,
    sampleReviews: [
      { rating: 5, reviewerName: 'Kazi Mushfiq', text: 'Burnished chestnut shade catches light cleanly and elevates plain khaki chinos effortlessly.', daysAgo: 3, helpfulCount: 8 },
      { rating: 5, reviewerName: 'Faridul Islam', text: 'Heel counter holds snugly with zero slipping even when worn barefoot or with ankle socks.', daysAgo: 8, helpfulCount: 6 },
      { rating: 4, reviewerName: 'Tariq Anwar', text: 'Hand-sewn apron stitching looks artisan and balanced across both left and right pairs.', daysAgo: 14, helpfulCount: 5 },
      { rating: 5, reviewerName: 'Nusrat Zaman', text: 'Bought as a wedding-guest shoe—rubber outsole prevented slipping on polished banquet marble.', daysAgo: 19, helpfulCount: 4 },
      { rating: 5, reviewerName: 'Sabbir Ahmed', text: 'Vamp softens smoothly over the instep within two wears with zero pinching.', daysAgo: 24, helpfulCount: 5 },
      { rating: 5, reviewerName: 'Ashfaqur Rahman', text: 'Cork footbed cushioning feels closer to a sneaker than a stiff dress flat.', daysAgo: 28, helpfulCount: 3 },
    ],
  },
  {
    id: 'fashion-prod-007',
    slug: 'rains-lohja-insulated-thermal-winter-jacket-bark-brown',
    name: 'Rains Lohja Insulated Thermal Winter Jacket (Bark Brown)',
    sku: 'UT-RN-LOHJA-BRK',
    brand: 'Rains',
    category: 'Jackets & Outerwear',
    price: 725,
    regularPrice: 920,
    stock: 20,
    weight: '860g',
    images: [
      'https://cdn.shopify.com/s/files/1/0828/6178/5328/files/rains_lohja_insulated_jacket_w3t1_bark_thermal_pack_1_05124336-459c-4ebc-ba9d-8070e129a204.jpg?width=900',
      'https://cdn.shopify.com/s/files/1/0828/6178/5328/files/rains_lohja_insulated_jacket_w3t1_bark_thermal_men_2_15b0de0d-12bd-47e8-af3a-47e5af68a262.jpg?width=900',
      'https://cdn.shopify.com/s/files/1/0828/6178/5328/files/rains_lohja_insulated_jacket_w3t1_bark_thermal_men_4_80d68327-f41f-4e2c-8d94-fd3421103fec.jpg?width=900',
    ],
    shortDescription:
      'Featherless insulated weatherproof winter parka coat combining matte PU waterproof exterior, fleece-lined handwarmer pockets, storm cuffs, and padded hood.',
    description: `Bridging rainwear and cold-weather warmth, the Rains Lohja Insulated Jacket packs lightweight featherless thermal padding beneath a smooth matte Bark Brown waterproof shell. Engineered with double-welded seams to seal out windchill and sleet, it delivers dependable cozy warmth without quilted puffer bulk.

Thoughtful winter details include fleece-lined side zip pockets for cold hands, recessed elastic ribbed storm cuffs inside the sleeves, a zip-up interior chest pocket, and a snug insulated drawcord hood.

Key Highlights:
• Smooth Matte Waterproof Exterior + Lightweight Featherless Thermal Fill
• Fleece-Lined Concealed Zip Pockets Keep Hands Toasty Outdoors
• Hidden Elasticated Ribbed Storm Cuffs Seal Out Cold Drafts
• Double-Welded Seams & Full Coated Zipper Front Placket`,
    tags: ['winter jacket', 'insulated coat', 'waterproof parka', 'outerwear', 'bark brown'],
    specifications: {
      Shell: '100% Polyester with Polyurethane Coating',
      Insulation: '100% Recycled Featherless Thermal Fill',
      WaterproofRating: 'W3 + T1 Thermal Protection',
      Seams: 'Double Ultrasonically Welded Seams',
      Cuffs: 'Internal Ribbed Storm Cuffs',
      Pockets: '2 Fleece-Lined Zip Pockets + 1 Inner Chest Pocket',
      Closure: 'Coated Zip with Concealed Snap Placket',
      Color: 'Bark Brown',
    },
    soldCount: 45,
    sampleReviews: [
      { rating: 5, reviewerName: 'Mehedi Hasan', text: 'Warm enough for chilly January mornings yet sleek enough without bubbly puffer baffles.', daysAgo: 2, helpfulCount: 10 },
      { rating: 5, reviewerName: 'Tahrima Noor', text: 'Fleece-lined hand pockets feel wonderfully soft the moment you slip fingers inside.', daysAgo: 5, helpfulCount: 7 },
      { rating: 4, reviewerName: 'Shohel Rana', text: 'Bark brown color looks earthy and pairs effortlessly with black or grey hoodies.', daysAgo: 8, helpfulCount: 5 },
      { rating: 5, reviewerName: 'Nabil Mahmud', text: 'Inner ribbed cuffs block wind up the forearm cleanly when riding a bike.', daysAgo: 11, helpfulCount: 6 },
      { rating: 5, reviewerName: 'Rasheda Khatun', text: 'Waterproof matte exterior handled misty rain easily without soaking through.', daysAgo: 14, helpfulCount: 4 },
      { rating: 5, reviewerName: 'Toufiqul Islam', text: 'Insulated hood sits snugly around ears without flopping over the eyes.', daysAgo: 17, helpfulCount: 5 },
      { rating: 4, reviewerName: 'Zerin Tasnim', text: 'Light enough to wear all morning without feeling heavy on the shoulders.', daysAgo: 20, helpfulCount: 3 },
      { rating: 5, reviewerName: 'Kamal Hossain', text: 'Inner zip pocket holds wallet and transit cards neatly tucked away.', daysAgo: 22, helpfulCount: 4 },
      { rating: 5, reviewerName: 'Rubina Akter', text: 'Zero synthetic rustling sound when moving your arms.', daysAgo: 24, helpfulCount: 5 },
      { rating: 5, reviewerName: 'Arman Siddiqui', text: 'Double-welded shoulder seams give crisp structured lines.', daysAgo: 26, helpfulCount: 3 },
      { rating: 4, reviewerName: 'Sadia Islam', text: 'Relaxed fit leaves easy room for a chunky knit sweater underneath.', daysAgo: 28, helpfulCount: 4 },
      { rating: 5, reviewerName: 'Imran Mahmud', text: 'Placket snap buttons feel sturdy and stay aligned.', daysAgo: 29, helpfulCount: 3 },
      { rating: 5, reviewerName: 'Mahfuz Alam', text: 'Easy to wipe coffee or rain splashes right off the matte coat.', daysAgo: 30, helpfulCount: 4 },
    ],
  },
  {
    id: 'fashion-prod-008',
    slug: 'everlane-renew-transit-commuter-backpack-27l-warm-quartz',
    name: 'Everlane ReNew Transit Recycled Commuter Backpack 27L (Warm Quartz)',
    sku: 'UT-EV-BPK-QTZ',
    brand: 'Everlane',
    category: 'Bags & Backpacks',
    price: 690,
    regularPrice: 850,
    stock: 28,
    weight: '710g',
    images: [
      'https://cdn.shopify.com/s/files/1/0623/7916/3734/files/0d817063_5256.jpg?width=900',
      'https://cdn.shopify.com/s/files/1/0623/7916/3734/files/377993de_06ec.jpg?width=900',
      'https://cdn.shopify.com/s/files/1/0623/7916/3734/files/04d03ff8_7e85.jpg?width=900',
    ],
    shortDescription:
      'Minimalist 27L everyday laptop & travel backpack crafted from 100% recycled water-resistant polyester with external 15" laptop sleeve, magnetic front flap, and luggage pass-through.',
    description: `Engineered for streamlined commutes and overnight carry-on organization, the Everlane ReNew Transit Backpack organizes daily tech and wardrobe layers in a crisp Warm Quartz minimalist shell. Constructed from 100% recycled water-resistant polyester twill, it stands up to daily subway, campus, and café wear.

Access a 15-inch laptop rapidly via the separate padded rear zip compartment, stash passports and chargers in the hidden exterior zip pocket, and drop dual water bottles inside internal elastic sleeves. A suitcase pass-through strap across the back panel locks cleanly onto rolling luggage handles.

Key Highlights:
• Spacious 27-Liter Capacity Crafted from Water-Resistant 100% Recycled Polyester
• Separate Quick-Access Padded Exterior Sleeve Fits up to 15-Inch Laptops
• Magnetic Snap Front Pocket + Two Concealed Exterior Zipper Pockets
• Built-In Luggage Handle Pass-Through & Padded Ergonomic Shoulder Straps`,
    tags: ['backpack', 'commuter bag', 'laptop backpack', 'travel pack', 'recycled canvas'],
    specifications: {
      Material: '100% Recycled Water-Resistant Polyester',
      Capacity: '27 Liters (44.5 × 30.5 × 18.5 cm)',
      LaptopSleeve: 'External Padded Pocket (Fits up to 15" Laptops)',
      BottlePockets: '2 Internal Elastic Slip Bottle Sleeves',
      LuggageStrap: 'Integrated Rear Rolling Luggage Pass-Through',
      TopHandle: 'Reinforced Webbing Grab Loop',
      Closure: 'Main Dual Zipper + Magnetic Catch Pocket',
      Color: 'Warm Quartz Stone',
    },
    soldCount: 63,
    sampleReviews: [
      { rating: 5, reviewerName: 'Farhana Rahman', text: 'Warm quartz stone tone looks clean and polished with trench coats and casual blazers.', daysAgo: 1, helpfulCount: 11 },
      { rating: 5, reviewerName: 'Nayeemul Hasan', text: 'Dedicated side-entry padded sleeve holds my 15-inch notebook securely without opening the main bay.', daysAgo: 3, helpfulCount: 8 },
      { rating: 5, reviewerName: 'Sultana Parvin', text: 'Luggage pass-through belt kept the pack upright atop my cabin trolley through transit.', daysAgo: 5, helpfulCount: 7 },
      { rating: 4, reviewerName: 'Mahmudul Bari', text: 'Internal water-bottle sleeves keep tumblers upright instead of rolling into headphones.', daysAgo: 7, helpfulCount: 5 },
      { rating: 5, reviewerName: 'Jannatul Ferdous', text: 'Magnetic front pocket snaps shut quietly with one hand at coffee counters.', daysAgo: 9, helpfulCount: 6 },
      { rating: 5, reviewerName: 'Rafat Hossain', text: 'Water-resistant weave brushed off light drizzles on campus walks without dampening books.', daysAgo: 11, helpfulCount: 4 },
      { rating: 5, reviewerName: 'Tasnia Karim', text: 'Padded shoulder straps stay comfortable even packed full with gym sneakers and lunch.', daysAgo: 13, helpfulCount: 7 },
      { rating: 4, reviewerName: 'Sajib Ahmed', text: 'Top front zippered pocket is ideal for sunglasses and boarding passes.', daysAgo: 15, helpfulCount: 5 },
      { rating: 5, reviewerName: 'Nafisa Tabassum', text: 'Internal zipper mesh pocket separates power bank cables neatly from clothes.', daysAgo: 17, helpfulCount: 4 },
      { rating: 5, reviewerName: 'Tarek Mahmud', text: 'Stand-up flat base makes loading folders at the office desk easy.', daysAgo: 19, helpfulCount: 6 },
      { rating: 5, reviewerName: 'Maliha Chowdhury', text: 'Minimal matte hardware avoids flashy reflective buckles.', daysAgo: 21, helpfulCount: 3 },
      { rating: 4, reviewerName: 'Asifur Rahman', text: 'Stitching along the shoulder anchor points feels tough and reinforced.', daysAgo: 23, helpfulCount: 4 },
      { rating: 5, reviewerName: 'Zerin Sultana', text: 'Fits seamlessly under airplane seats even packed for a two-day conference.', daysAgo: 25, helpfulCount: 5 },
      { rating: 5, reviewerName: 'Rezaul Karim', text: 'Wipes clean smoothly with mild soap whenever set down on commuter floors.', daysAgo: 27, helpfulCount: 3 },
      { rating: 5, reviewerName: 'Amina Begum', text: 'Featherlight build makes commuting far gentler on shoulders.', daysAgo: 28, helpfulCount: 4 },
      { rating: 5, reviewerName: 'Kawsar Ali', text: 'Clean rectangular shape maximizes laptop and textbook capacity.', daysAgo: 29, helpfulCount: 3 },
      { rating: 5, reviewerName: 'Shadman Sakib', text: 'Smooth two-way main zippers open effortlessly all the way down.', daysAgo: 30, helpfulCount: 4 },
    ],
  },
  {
    id: 'fashion-prod-009',
    slug: 'everlane-relaxed-rigid-organic-cotton-denim-jeans-dark-indigo',
    name: 'Everlane Relaxed Rigid Organic Cotton Denim Jeans (Dark Indigo)',
    sku: 'UT-EV-DNM-IND',
    brand: 'Everlane',
    category: 'Denim & Trousers',
    price: 655,
    regularPrice: 820,
    stock: 30,
    weight: '680g',
    images: [
      'https://cdn.shopify.com/s/files/1/0623/7916/3734/files/2026-08-02_M-BTM-DNM-RGD-RLX-DARK_M1.jpg?width=900',
      'https://cdn.shopify.com/s/files/1/0623/7916/3734/files/2026-08-02_M-BTM-DNM-RGD-RLX-DARK_flat.jpg?width=900',
      'https://cdn.shopify.com/s/files/1/0623/7916/3734/files/2026-08-02_M-BTM-DNM-RGD-RLX-DARK_M2.jpg?width=900',
    ],
    shortDescription:
      '100% organic non-stretch rigid heavyweight cotton denim cut with a relaxed straight thigh and full-length leg in deep rinsed Dark Indigo wash.',
    description: `Cut for effortless structure and authentic vintage denim drape, these Relaxed Rigid Organic Cotton Jeans deliver classic 13oz non-stretch twill body in a versatile deep Dark Indigo rinse. Featuring an easy roomier thigh that falls into a clean straight leg opening, they stack neatly over low-top sneakers or leather boots alike.

Constructed with copper-tone rivets, reinforced five-pocket styling, contrast tobacco topstitching, and durable zip fly, the 100% organic cotton weave molds naturally to your body over time while preserving crisp leg structure.

Key Highlights:
• 100% Certified Organic Non-Stretch Rigid Cotton Denim (13oz Mid-Heavyweight)
• Relaxed Fit Through Hip & Thigh with Timeless Straight Leg Cut
• Deep Dark Indigo Clean Rinse Pairs Easily with Dress Shirts or Tees
• Classic Five-Pocket Styling with Copper Hardware & Contrast Stitching`,
    tags: ['denim jeans', 'mens jeans', 'straight fit denim', 'organic cotton denim', 'dark indigo'],
    specifications: {
      Material: '100% Organic Non-Stretch Cotton Denim',
      FabricWeight: '13 oz Rigid Heritage Twill',
      Fit: 'Relaxed Through Thigh, Straight Leg',
      Rise: 'Mid-Rise Classic Waistband',
      Closure: 'Zip Fly with Metal Shank Top Button',
      Pockets: 'Traditional 5-Pocket Layout with Rivet Reinforcement',
      Care: 'Machine Wash Cold Inside Out, Line Dry',
      Color: 'Dark Indigo Rinse',
    },
    soldCount: 51,
    sampleReviews: [
      { rating: 5, reviewerName: 'Tahsinul Kabir', text: 'Real 100% rigid cotton drape holds a clean vertical line instead of clinging like elastane jeans.', daysAgo: 2, helpfulCount: 9 },
      { rating: 5, reviewerName: 'Jamilur Rahman', text: 'Deep dark indigo pairs smoothly with an Oxford button-down for Friday casual office days.', daysAgo: 5, helpfulCount: 7 },
      { rating: 4, reviewerName: 'Riyadul Islam', text: 'Relaxed thigh cut gives great breathing room without looking overly baggy at the cuff.', daysAgo: 9, helpfulCount: 5 },
      { rating: 5, reviewerName: 'Faisal Ahmed', text: 'Contrast tobacco stitching and solid copper rivets look crisp and heritage-inspired.', daysAgo: 12, helpfulCount: 6 },
      { rating: 5, reviewerName: 'Mushfiqur Rahim', text: 'After three washes in cold water the indigo stays rich with subtle natural creases.', daysAgo: 16, helpfulCount: 4 },
      { rating: 5, reviewerName: 'Sajjad Hossain', text: 'Waistband softened nicely within two wears while keeping knees free of bagging.', daysAgo: 19, helpfulCount: 5 },
      { rating: 4, reviewerName: 'Nayeem Hasan', text: 'Leg opening sits clean over leather Chelsea boots as well as canvas low tops.', daysAgo: 22, helpfulCount: 3 },
      { rating: 5, reviewerName: 'Tanvirul Bari', text: 'Deep front pockets easily fit a phone without poking out while seated.', daysAgo: 25, helpfulCount: 4 },
      { rating: 5, reviewerName: 'Asif Iqbal', text: 'True waist sizing matched my favorite heritage jeans out of the bag.', daysAgo: 28, helpfulCount: 4 },
      { rating: 5, reviewerName: 'Rohan Zaman', text: 'Substantial 13oz weight feels dependable across all four seasons.', daysAgo: 30, helpfulCount: 3 },
    ],
  },
  {
    id: 'fashion-prod-010',
    slug: 'kotn-mona-merino-wool-button-cardigan-purple-reign',
    name: 'Kotn Mona Merino Wool Button-Front Cardigan (Purple Reign)',
    sku: 'UT-KT-CDG-PRP',
    brand: 'Kotn',
    category: 'Knitwear & Sweaters',
    price: 620,
    regularPrice: 780,
    stock: 17,
    weight: '390g',
    images: [
      'https://cdn.shopify.com/s/files/1/0932/1356/files/WOMENS_MONA_MERINO_CARDIGAN_PURPLE_REIGN_02.jpg?width=900',
      'https://cdn.shopify.com/s/files/1/0932/1356/files/WOMENS_MONA_MERINO_CARDIGAN_PURPLE_REIGN_01.jpg?width=900',
      'https://cdn.shopify.com/s/files/1/0932/1356/files/WOMENS_MONA_MERINO_CARDIGAN_PURPLE_REIGN_05.jpg?width=900',
    ],
    shortDescription:
      'Fine-gauge 100% extra-fine Merino wool V-neck cardigan sweater featuring horn-finish tonal buttons, dropped shoulders, and ribbed cuffs in rich Purple Reign plum.',
    description: `Spun from breathable extra-fine Merino wool yarn, the Kotn Mona Cardigan delivers cloud-soft drape and jewel-toned Purple Reign warmth without bulk. Designed with an effortless relaxed body, flattering deep V neckline, and ribbed waist hem, it styles seamlessly buttoned up as a standalone top or worn open over ribbed tanks and midi dresses.

Natural Merino fibers regulate warmth smoothly indoors and outdoors while resisting pilling and retaining clean knit structure wash after wash.

Key Highlights:
• 100% Extra-Fine Non-Mulesed Merino Wool Knit — Soft & Breathable
• Relaxed Dropped-Shoulder Cut with Neat Rib-Knit Cuffs & Bottom Band
• Deep Plunge V-Neck Placket with Five Matte Tonal Horn-Effect Buttons
• Vibrant Plum Purple Reign Hue Brings Rich Color to Neutral Wardrobes`,
    tags: ['cardigan', 'merino sweater', 'womens knitwear', 'button cardigan', 'purple sweater'],
    specifications: {
      Material: '100% Extra-Fine Merino Wool',
      Neckline: 'Classic V-Neck Front Button Placket',
      Fit: 'Slightly Relaxed Boxy Silhouette',
      CuffsHem: 'Fine-Ribbed Stretch Trim',
      Buttons: '5 Tonal Matte Horn-Finish Buttons',
      Weight: 'Mid-Light Year-Round Layering Knit',
      Care: 'Hand Wash Cold, Dry Flat',
      Color: 'Purple Reign (Plum)',
    },
    soldCount: 34,
    sampleReviews: [
      { rating: 5, reviewerName: 'Tasnimul Fariha', text: 'Deep plum purple shade looks vibrant in person and soft Merino feels completely itch-free.', daysAgo: 2, helpfulCount: 9 },
      { rating: 5, reviewerName: 'Marufa Akter', text: 'Buttoned up over high-waisted trousers it works neatly on its own without an extra cami.', daysAgo: 6, helpfulCount: 7 },
      { rating: 5, reviewerName: 'Nusrat Islam', text: 'Sleeves billow subtly above the ribbed wrist cuffs for a polished modern drape.', daysAgo: 10, helpfulCount: 6 },
      { rating: 4, reviewerName: 'Sadia Khan', text: 'Tonal matte buttons blend smoothly into the knit placket without looking shiny.', daysAgo: 14, helpfulCount: 4 },
      { rating: 5, reviewerName: 'Sanjida Alam', text: 'Lightweight enough to fold into a tote for chilly air-conditioned offices.', daysAgo: 18, helpfulCount: 5 },
      { rating: 5, reviewerName: 'Zakia Rahman', text: 'Ribbed bottom hem hits cleanly right at the hip bone.', daysAgo: 21, helpfulCount: 4 },
      { rating: 5, reviewerName: 'Ruhana Sultana', text: 'Zero fuzz shedding onto black trousers even during the first full day out.', daysAgo: 24, helpfulCount: 5 },
      { rating: 4, reviewerName: 'Farzana Yasmin', text: 'Cold hand wash and flat towel dry preserved the exact shoulder shape.', daysAgo: 27, helpfulCount: 3 },
      { rating: 5, reviewerName: 'Maliha Zaman', text: 'Wore it open over a white tank and cream linen pants—instantly pulled the look together.', daysAgo: 29, helpfulCount: 4 },
    ],
  },
  {
    id: 'fashion-prod-011',
    slug: 'tentree-treefleece-reynard-organic-pullover-hoodie-black',
    name: 'Tentree TreeFleece Reynard Organic Blend Pullover Hoodie (Meteorite Black)',
    sku: 'UT-TT-HD-BLK',
    brand: 'Tentree',
    category: 'Hoodies & Sweatshirts',
    price: 585,
    regularPrice: 740,
    stock: 36,
    weight: '520g',
    images: [
      'https://cdn.shopify.com/s/files/1/2341/3995/files/Black-Men_s-Eco-Friendly-Pullover-Hoodie_4.jpg?width=900',
      'https://cdn.shopify.com/s/files/1/2341/3995/files/Black-Men_s-Eco-Friendly-Pullover-Hoodie_13.jpg?width=900',
      'https://cdn.shopify.com/s/files/1/2341/3995/files/Black-Men_s-Eco-Friendly-Pullover-Hoodie_1.jpg?width=900',
    ],
    shortDescription:
      'Ultra-soft brushed TreeFleece pullover hoodie spun from organic cotton, TENCEL lyocell, and recycled polyester with double-lined hood, kangaroo pocket, and ribbed trim.',
    description: `Crafted in Tentree's signature TreeFleece fabric blend—combining organic cotton, silky TENCEL lyocell, and recycled polyester—the Reynard Pullover Hoodie balances breathable lightweight comfort with plush brushed-fleece softness inside. Its crisp Meteorite Black finish stays clean through everyday city wear and lounging alike.

Thoughtful construction includes a double-layered hood with metal-tipped drawcords, spacious front kangaroo pocket with bartack stress reinforcements, and resilient 2x2 ribbed cuffs and hem that bounce back after washing.

Key Highlights:
• Plush TreeFleece Interior (55% Organic Cotton / 26% Recycled Polyester / 19% TENCEL)
• Double-Lined Drawstring Hood with Reinforced Metal Grommets
• Classic Kangaroo Front Pocket with Reinforced Corner Stitching
• Medium-Stretch Knit Holds Collar & Waistband Structure Over Time`,
    tags: ['pullover hoodie', 'black hoodie', 'organic cotton fleece', 'streetwear', 'casual hoodie'],
    specifications: {
      Material: '55% Organic Cotton, 26% Recycled Polyester, 19% TENCEL Lyocell',
      FabricFinish: 'Brushed Fleece Interior, Smooth Knit Face',
      Hood: 'Two-Piece Double-Lined with Drawcord',
      Pocket: 'Front Kangaroo Handwarmer Pocket',
      Fit: 'Regular Everyday Pullover Fit',
      Trim: 'Heavyweight Ribbed Cuffs & Hem',
      Care: 'Machine Wash Cold, Tumble Dry Low',
      Color: 'Meteorite Black',
    },
    soldCount: 86,
    sampleReviews: [
      { rating: 5, reviewerName: 'Rashedul Karim', text: 'TENCEL blend makes the fleece drape noticeably smoother and softer than stiff basic hoodies.', daysAgo: 1, helpfulCount: 10 },
      { rating: 5, reviewerName: 'Tanjim Chowdhury', text: 'Double-layered hood holds a nice structured shape around the collar instead of lying flat.', daysAgo: 3, helpfulCount: 8 },
      { rating: 5, reviewerName: 'Hasib Ahmed', text: 'Jet-black wash stayed crisp after multiple washes without fading into washed grey.', daysAgo: 5, helpfulCount: 7 },
      { rating: 4, reviewerName: 'Mizan Rahman', text: 'Medium fleece weight works comfortably under a denim or leather jacket.', daysAgo: 7, helpfulCount: 5 },
      { rating: 5, reviewerName: 'Kawsar Hasan', text: 'Kangaroo pocket openings stay flat and reinforced with solid side stitching.', daysAgo: 9, helpfulCount: 6 },
      { rating: 5, reviewerName: 'Fahim Alam', text: 'Inside brushed fleece feels pillowy without leaving dark lint specks on white tees.', daysAgo: 11, helpfulCount: 4 },
      { rating: 5, reviewerName: 'Sabbir Khan', text: 'Metal drawcord aglets prevent fraying in the laundry.', daysAgo: 13, helpfulCount: 5 },
      { rating: 4, reviewerName: 'Nayeem Bari', text: 'Ribbed wrist cuffs hug cleanly even when pushed up along forearms.', daysAgo: 15, helpfulCount: 3 },
      { rating: 5, reviewerName: 'Saifuddin Ahmed', text: 'Super versatile staple—wore it traveling on a night train and kept cozy throughout.', daysAgo: 17, helpfulCount: 6 },
      { rating: 5, reviewerName: 'Imran Uddin', text: 'Shoulder fit sits right on the bone without sloppy oversized sag.', daysAgo: 19, helpfulCount: 4 },
      { rating: 5, reviewerName: 'Nadia Chowdhury', text: 'Ordered a medium for an easy unisex lounge fit and love the soft handfeel.', daysAgo: 21, helpfulCount: 5 },
      { rating: 4, reviewerName: 'Tariqul Islam', text: 'Breathable enough that you don’t overheat quickly indoors.', daysAgo: 23, helpfulCount: 3 },
      { rating: 5, reviewerName: 'Jubayer Ahmed', text: 'Hem band sits snug around the waist without riding up.', daysAgo: 25, helpfulCount: 4 },
      { rating: 5, reviewerName: 'Ahsanul Kabir', text: 'Minimal tiny tree emblem near the hem keeps the chest clean.', daysAgo: 27, helpfulCount: 3 },
      { rating: 5, reviewerName: 'Shafqat Islam', text: 'Reached for this hoodie four times a week since it arrived.', daysAgo: 29, helpfulCount: 5 },
    ],
  },
  {
    id: 'fashion-prod-012',
    slug: 'everlane-organic-twill-straight-chino-pants-khaki',
    name: 'Everlane Organic Cotton Twill Straight Chino Pants (Khaki)',
    sku: 'UT-EV-CHN-KHK',
    brand: 'Everlane',
    category: 'Denim & Trousers',
    price: 550,
    regularPrice: 695,
    stock: 27,
    weight: '460g',
    images: [
      'https://cdn.shopify.com/s/files/1/0623/7916/3734/files/2026-09-27_M-BTM-HRC-STRT-PNT-TRNCH_M1.jpg?width=900',
      'https://cdn.shopify.com/s/files/1/0623/7916/3734/files/2026-09-27_M-BTM-HRC-STRT-PNT-TRNCH_flat.jpg?width=900',
      'https://cdn.shopify.com/s/files/1/0623/7916/3734/files/2026-09-27_M-BTM-HRC-STRT-PNT-TRNCH_M2.jpg?width=900',
    ],
    shortDescription:
      'Clean straight-leg everyday chino trousers woven in garment-washed organic cotton stretch twill with slash front pockets and buttoned rear welt pockets.',
    description: `Cut from smooth, garment-washed organic cotton twill with a touch of 2% elastane stretch, these Straight Chino Pants move naturally from weekday desk hours to relaxed weekends. A clean straight leg balances classic tailored proportions without squeezing at the calf or billowing around shoes.

Detail touches include breathable herringbone cotton pocket bags, slanted trouser-style side pockets, dual rear buttoned welt pockets, and corozo nut button fly closure.

Key Highlights:
• 98% Organic Cotton Twill + 2% Elastane Comfort Four-Season Stretch
• Classic Straight-Leg Cut Flattering with Loafers, Boots, or Court Sneakers
• Garment-Washed Soft Peached Handfeel Ready Out of the Package
• Reinforced Belt Loops, Zipper Fly & Concealed Rear Button Welt Pockets`,
    tags: ['chino pants', 'khaki trousers', 'mens pants', 'straight chino', 'smart casual trousers'],
    specifications: {
      Material: '98% Organic Cotton Twill, 2% Elastane',
      Fit: 'Regular Straight Leg',
      Rise: 'Standard Mid-Rise',
      FrontPockets: '2 Slanted Trouser Side Pockets',
      BackPockets: '2 Button-Through Rear Welt Pockets',
      Closure: 'Zipper Fly + Natural Corozo Button',
      Care: 'Machine Wash Cold, Warm Iron Optional',
      Color: 'Trench Coat Khaki',
    },
    soldCount: 57,
    sampleReviews: [
      { rating: 5, reviewerName: 'Zahirul Islam', text: '2% stretch twill makes squatting or climbing stairs completely effortless while looking crisp.', daysAgo: 2, helpfulCount: 8 },
      { rating: 5, reviewerName: 'Anwar Hossain', text: 'Trench khaki tone hits that sweet spot—not too yellow and not overly pale.', daysAgo: 4, helpfulCount: 7 },
      { rating: 5, reviewerName: 'Mahfuzur Karim', text: 'Straight cut falls cleanly onto low-top white sneakers without puddling.', daysAgo: 7, helpfulCount: 5 },
      { rating: 4, reviewerName: 'Rashed Khan', text: 'Soft garment-washed fabric feels broken in from the very first morning wear.', daysAgo: 10, helpfulCount: 4 },
      { rating: 5, reviewerName: 'Sabbir Ahmed', text: 'Deep pocket bags keep keys from poking against the thigh while seated.', daysAgo: 13, helpfulCount: 6 },
      { rating: 5, reviewerName: 'Kamrul Hasan', text: 'Rear buttoned welt pockets lie completely flat and keep a slim leather cardholder secure.', daysAgo: 16, helpfulCount: 3 },
      { rating: 5, reviewerName: 'Tarik Mahmud', text: 'Barely wrinkles at the back of the knee even after an hour commute.', daysAgo: 19, helpfulCount: 5 },
      { rating: 4, reviewerName: 'Ashraful Alam', text: 'Natural matte corozo button gives a subtle elevated menswear detail.', daysAgo: 22, helpfulCount: 4 },
      { rating: 5, reviewerName: 'Farid Hossain', text: 'Great office staple that pairs with navy blazers, oxford shirts, or crisp black tees.', daysAgo: 25, helpfulCount: 5 },
      { rating: 5, reviewerName: 'Imran Chowdhury', text: 'Waistband sizing stays accurate with zero stretching out by day’s end.', daysAgo: 27, helpfulCount: 3 },
      { rating: 5, reviewerName: 'Nabil Siddiqui', text: 'Heavy-enough twill holds shape smoothly in humid weather.', daysAgo: 29, helpfulCount: 4 },
      { rating: 5, reviewerName: 'Sohel Mia', text: 'Stitching along inseams is tight and straight throughout.', daysAgo: 30, helpfulCount: 3 },
    ],
  },
  {
    id: 'fashion-prod-013',
    slug: 'kotn-egyptian-cotton-relaxed-cargo-pants-olive',
    name: 'Kotn Egyptian Cotton Relaxed Utility Cargo Pants (Olive Green)',
    sku: 'UT-KT-CRG-OLV',
    brand: 'Kotn',
    category: 'Denim & Trousers',
    price: 515,
    regularPrice: 660,
    stock: 22,
    weight: '510g',
    images: [
      'https://cdn.shopify.com/s/files/1/0932/1356/files/WOMENS_POCKET_CARGO_PANT_OLIVE_01.jpg?width=900',
      'https://cdn.shopify.com/s/files/1/0932/1356/files/WOMENS_POCKET_CARGO_PANT_OLIVE_03.jpg?width=900',
      'https://cdn.shopify.com/s/files/1/0932/1356/files/WOMENS_POCKET_CARGO_PANT_OLIVE_02.jpg?width=900',
    ],
    shortDescription:
      'High-waisted wide-leg women’s utility cargo trousers woven in breathable long-staple Egyptian cotton twill with roomy thigh bellow pockets and tailored belt loops.',
    description: `Elevating classic utility styling into a crisp modern silhouette, the Kotn Women's Pocket Cargo Pants pair a clean high-waisted tailored front with relaxed wide-leg volume. Cut from durable 100% Egyptian cotton twill in earthy Olive Green, they hold crisp architectural drape while remaining cool on warm days.

Functional gusseted thigh cargo pockets sit streamlined along the outer leg without bulging awkwardly, paired with deep front trouser pockets and clean back patch pockets.

Key Highlights:
• 100% Breathable Long-Staple Egyptian Cotton Canvas Twill
• Flattering High-Rise Waist with Wide Tailored Streetwear Leg
• Low-Profile Expandable Side Bellow Cargo Pockets with Flap Closure
• Belt-Looped Waistband Pairs Easily with Cropped Knits & Structured Tees`,
    tags: ['cargo pants', 'womens trousers', 'olive cargo', 'wide leg pants', 'utility style'],
    specifications: {
      Material: '100% Egyptian Cotton Twill',
      Rise: 'High-Waisted Fit',
      LegShape: 'Relaxed Wide Straight Cut',
      Pockets: '2 Side Slash, 2 Thigh Cargo Flap Pockets, 2 Back',
      Closure: 'Zip Fly with Concealed Hook & Button',
      Color: 'Olive Green',
      WashCare: 'Machine Wash Cold, Hang Dry',
    },
    soldCount: 48,
    sampleReviews: [
      { rating: 5, reviewerName: 'Maliha Rahman', text: 'High waist and straight wide leg look genuinely polished rather than sloppy baggy cargo.', daysAgo: 2, helpfulCount: 8 },
      { rating: 5, reviewerName: 'Zerin Tabassum', text: 'Egyptian cotton fabric feels breathable even during sunny afternoon errands.', daysAgo: 6, helpfulCount: 6 },
      { rating: 4, reviewerName: 'Priti Mondal', text: 'Olive tone matches cream knitwear, black bodysuits, and crisp white sneakers seamlessly.', daysAgo: 10, helpfulCount: 5 },
      { rating: 5, reviewerName: 'Nusrat Islam', text: 'Side thigh pockets lie flush when empty and easily hold AirPods or lip balm.', daysAgo: 14, helpfulCount: 7 },
      { rating: 5, reviewerName: 'Saima Chowdhury', text: 'Waistband sits snug without gapping at the lower back.', daysAgo: 18, helpfulCount: 4 },
      { rating: 5, reviewerName: 'Anika Sultana', text: 'Clean hem length sits effortlessly atop chunky sneakers or platform sandals.', daysAgo: 23, helpfulCount: 5 },
      { rating: 5, reviewerName: 'Tania Begum', text: 'Fabric holds structure through a full eight-hour outing with minimal creasing.', daysAgo: 27, helpfulCount: 3 },
    ],
  },
  {
    id: 'fashion-prod-014',
    slug: 'marine-layer-marcus-quarter-zip-pullover-sweater-navy',
    name: 'Marine Layer Marcus Cotton-Blend Quarter-Zip Pullover Sweater (Navy)',
    sku: 'UT-ML-QZIP-NVY',
    brand: 'Marine Layer',
    category: 'Knitwear & Sweaters',
    price: 480,
    regularPrice: 620,
    stock: 20,
    weight: '430g',
    images: [
      'https://cdn.shopify.com/s/files/1/0831/9103/files/H2_M_Marcus_Quarter_Zip_Sweater_Navy-Final-Web_6220b65c-f2cf-49bc-aa10-427cbb1f99fd.jpg?width=900',
      'https://cdn.shopify.com/s/files/1/0831/9103/files/H2_M_Marcus_Quarter_Zip_Sweater_Navy-13461-Final-Web.jpg?width=900',
      'https://cdn.shopify.com/s/files/1/0831/9103/files/H2_M_Marcus_Quarter_Zip_Sweater_Navy-13468-Final-Web.jpg?width=900',
    ],
    shortDescription:
      'Refined textured cotton-blend quarter-zip knit pullover sweater in deep Midnight Navy featuring stand mock collar, brass metal zip pull, and ribbed trim.',
    description: `Built for effortless desk-to-dinner layering, the Marine Layer Marcus Quarter-Zip Sweater combines soft organic cotton yarns with subtle textured knit dimension. Unlike heavy winter wool, its breathable mid-weight gauge layers cleanly over collared shirts or crisp crew tees without overheating indoors.

Finished with a structured fold-over mock neck, smooth antique brass metal quarter zipper, and clean ribbed cuffs and waistband that stay tidy all evening.

Key Highlights:
• Soft Breathable Textured Cotton-Blend Knit Ideal for Mild & Cool Weather
• Clean Antique Metal Quarter-Zip Placket with Fold-Flat Mock Collar
• Tailored Smart-Casual Fit Layers Smoothly Over Dress Shirts or Tees
• Structured 1x1 Ribbed Cuffs & Hem Resist Stretching Out`,
    tags: ['quarter zip sweater', 'mens knitwear', 'navy pullover', 'smart casual', 'layered sweater'],
    specifications: {
      Material: 'Cotton-Viscose Soft Textured Knit Blend',
      Collar: 'Mock Neck with Metal Quarter-Zip Placket',
      Fit: 'Classic Tailored Regular Fit',
      Gauge: 'Mid-Weight Fine Textured Knit',
      Trim: 'Rib-Knit Neckline, Cuffs & Bottom Band',
      Care: 'Machine Wash Cold Delicate, Lay Flat to Dry',
      Color: 'Midnight Navy',
    },
    soldCount: 26,
    sampleReviews: [
      { rating: 5, reviewerName: 'Asif Chowdhury', text: 'Wore it over a light blue dress shirt to a client dinner and the collar sits flat without bunching.', daysAgo: 4, helpfulCount: 6 },
      { rating: 5, reviewerName: 'Rohan Ahmed', text: 'Antique zipper glides up smoothly and knit weight works pleasantly in mild evening breezes.', daysAgo: 11, helpfulCount: 5 },
      { rating: 4, reviewerName: 'Farhan Tanvir', text: 'Deep navy shade pairs nicely with camel chinos as well as faded grey jeans.', daysAgo: 19, helpfulCount: 4 },
      { rating: 5, reviewerName: 'Tariqul Islam', text: 'Soft cotton-blend surface never feels prickly around the neck.', daysAgo: 26, helpfulCount: 3 },
    ],
  },
  {
    id: 'fashion-prod-015',
    slug: 'everlane-fine-knit-funnel-neck-mini-dress-whisper-pink',
    name: 'Everlane Fine-Knit Funnel-Neck Long Sleeve Mini Dress (Whisper Pink)',
    sku: 'UT-EV-DRS-PNK',
    brand: 'Everlane',
    category: "Women's Dresses",
    price: 450,
    regularPrice: 590,
    stock: 23,
    weight: '380g',
    images: [
      'https://cdn.shopify.com/s/files/1/0623/7916/3734/files/2026-10-11_F-DRS-VST-LS-MINI-PINK_01.jpg?width=900',
      'https://cdn.shopify.com/s/files/1/0623/7916/3734/files/2026-10-11_F-DRS-VST-LS-MINI-PINK_flat.jpg?width=900',
      'https://cdn.shopify.com/s/files/1/0623/7916/3734/files/2026-10-11_F-DRS-VST-LS-MINI-PINK_02.jpg?width=900',
    ],
    shortDescription:
      'Minimalist A-line long-sleeve mini sweater dress crafted in smooth fine-gauge viscose-nylon knit with gentle mock funnel neck in soft Whisper Pink.',
    description: `Sleek, easy to dress up or down, the Everlane Fine-Knit Funnel-Neck Mini Dress skims the figure softly with an effortless A-line drape. Spun in a smooth fine-gauge viscose-blend Milano stitch, it delivers clean opacity and gentle stretch without clinging awkwardly.

Pair with white leather sneakers and a trench coat for daytime gallery strolls, or elevate effortlessly with ankle boots and minimalist jewelry for evening gatherings.

Key Highlights:
• Smooth Fine-Gauge Milano Knit — Substantial Opacity & Soft Flow
• Subtle Elevated Funnel-Neck Collar & Clean Long Tapered Sleeves
• Easy Relaxed A-Line Skirt Hem Falling Above the Knee
• Soft Pastel Whisper Pink Shade Complements Trench, Black, & Cream Outerwear`,
    tags: ['mini dress', 'knit dress', 'womens dress', 'funnel neck dress', 'pink dress'],
    specifications: {
      Material: '65% Viscose, 35% Recycled Nylon Fine Milano Knit',
      Silhouette: 'Relaxed Skimming A-Line Mini Length',
      Neckline: 'Mock Funnel Collar',
      Sleeves: 'Full-Length Tapered Knit Sleeves',
      Closure: 'Effortless Pull-On Style',
      Care: 'Hand Wash Cold or Gentle Bag Cycle, Dry Flat',
      Color: 'Whisper Pink',
    },
    soldCount: 61,
    sampleReviews: [
      { rating: 5, reviewerName: 'Tahrima Sultana', text: 'Milano knit feels surprisingly silky and hangs with clean weight rather than clinging.', daysAgo: 1, helpfulCount: 10 },
      { rating: 5, reviewerName: 'Nadia Rahman', text: 'Whisper pink color looks soft and flattering against warm skin tones.', daysAgo: 3, helpfulCount: 8 },
      { rating: 5, reviewerName: 'Sadia Chowdhury', text: 'Paired it with white sneakers for brunch and swapped into heels effortlessly for dinner.', daysAgo: 5, helpfulCount: 6 },
      { rating: 4, reviewerName: 'Farhana Akter', text: 'Funnel neckline sits gently without pressing tightly around the throat.', daysAgo: 7, helpfulCount: 5 },
      { rating: 5, reviewerName: 'Tasnim Zaman', text: 'Opaque fine stitch needs zero slip underneath even in bright sunlight.', daysAgo: 9, helpfulCount: 7 },
      { rating: 5, reviewerName: 'Rubina Begum', text: 'Sleeves reach properly to the wrist without riding awkwardly high.', daysAgo: 11, helpfulCount: 4 },
      { rating: 5, reviewerName: 'Sumaiya Islam', text: 'Packs cleanly into weekend duffels with zero ironing needed on arrival.', daysAgo: 13, helpfulCount: 5 },
      { rating: 4, reviewerName: 'Maliha Kabir', text: 'A-line skirt skims hips neatly—comfortable after sitting at café tables.', daysAgo: 15, helpfulCount: 3 },
      { rating: 5, reviewerName: 'Zakia Hossain', text: 'Subtle sheen elevates this way beyond a plain cotton T-shirt dress.', daysAgo: 17, helpfulCount: 4 },
      { rating: 5, reviewerName: 'Saima Alam', text: 'True to size—gives an easy tailored fit without feeling tight anywhere.', daysAgo: 19, helpfulCount: 5 },
      { rating: 5, reviewerName: 'Anika Parvin', text: 'Looks super chic layered beneath a structured black coat.', daysAgo: 21, helpfulCount: 3 },
      { rating: 4, reviewerName: 'Fariha Ahmed', text: 'Washed gently in a mesh laundry bag and held exact length cleanly.', daysAgo: 23, helpfulCount: 4 },
      { rating: 5, reviewerName: 'Ruhana Noor', text: 'Minimalist cut shows off statement earrings nicely.', daysAgo: 25, helpfulCount: 3 },
      { rating: 5, reviewerName: 'Priti Das', text: 'Softest knit dress in my closet—zero static cling.', daysAgo: 27, helpfulCount: 5 },
      { rating: 5, reviewerName: 'Shaila Karim', text: 'Balanced length sits gracefully just above mid-thigh.', daysAgo: 28, helpfulCount: 4 },
      { rating: 5, reviewerName: 'Zerin Rahman', text: 'Edges around cuffs and hem never curl upward after washing.', daysAgo: 29, helpfulCount: 3 },
      { rating: 5, reviewerName: 'Mim Akter', text: 'Comfortable stretch feels effortless all day long.', daysAgo: 30, helpfulCount: 4 },
      { rating: 4, reviewerName: 'Nafisa Islam', text: 'Lovely soft rose-tint hue far prettier in real life than on screen.', daysAgo: 30, helpfulCount: 3 },
    ],
  },
  {
    id: 'fashion-prod-016',
    slug: 'thursday-summit-brushed-heavyweight-flannel-shirt-evergreen',
    name: 'Thursday Summit Brushed Heavyweight Flannel Shirt (Evergreen Plaid)',
    sku: 'UT-TB-FLN-EGR',
    brand: 'Thursday Boots',
    category: 'Shirts & Tops',
    price: 420,
    regularPrice: 540,
    stock: 31,
    weight: '420g',
    images: [
      'https://cdn.shopify.com/s/files/1/0419/1525/files/1024x1024-Mens-Shirts-SummitFlannel-Evergreen-110123-Front.jpg',
      'https://cdn.shopify.com/s/files/1/0419/1525/files/1024x1024-Mens-Shirts-SummitFlannel-Evergreen-110123-Rear.jpg',
      'https://cdn.shopify.com/s/files/1/0419/1525/files/1024x1024-Mens-Shirts-SummitFlannel-Evergreen-110123-Folded.jpg',
    ],
    shortDescription:
      'Double-brushed heavyweight 100% cotton yarn-dyed flannel button-up shirt in rich Evergreen & Charcoal tartan check with dual utility chest flap pockets.',
    description: `Woven from double-brushed heavyweight long-staple cotton twill, the Summit Flannel Shirt delivers plush chamois warmth and rugged outdoor heritage appeal. Yarn-dyed Evergreen forest plaid tones stay saturated wash after wash without flat printed patterns.

Styled as either an everyday button-down or an open overshirt layered over crisp tees, it features twin button-flap chest pockets, reinforced locker loop on the back yoke, and thick horn-finish buttons.

Key Highlights:
• Heavyweight 7.5oz Double-Brushed 100% Cotton Yarn-Dyed Twill
• Crisp Evergreen & Charcoal Tartan Plaid Pattern Aligned Across Pockets
• Two Utility Button-Flap Chest Pockets & Adjustable Barrel Cuffs
• Versatile Cut Wears Smoothly Solo or Unbuttoned as a Shacket`,
    tags: ['flannel shirt', 'plaid shirt', 'mens button down', 'evergreen shirt', 'casual overshirt'],
    specifications: {
      Material: '100% Double-Brushed Long-Staple Cotton',
      FabricWeight: '7.5 oz Heavyweight Twill Flannel',
      Collar: 'Soft Point Button-Down Placket',
      Pockets: '2 Button-Flap Chest Utility Pockets',
      Buttons: 'Durable Matte Horn-Look Resin Buttons',
      Fit: 'Untucked Tailored Everyday Cut',
      Care: 'Machine Wash Cold, Tumble Dry Low',
      Color: 'Evergreen Plaid',
    },
    soldCount: 39,
    sampleReviews: [
      { rating: 5, reviewerName: 'Toufikul Bari', text: '7.5oz brushed twill feels substantial enough to wear open over a white tee like a light overshirt.', daysAgo: 3, helpfulCount: 7 },
      { rating: 5, reviewerName: 'Nabil Khan', text: 'Pattern alignment across both buttoned chest pockets looks top-notch and carefully sewn.', daysAgo: 8, helpfulCount: 6 },
      { rating: 4, reviewerName: 'Kawsar Islam', text: 'Double-brushed inside feels wonderfully cozy during crisp late-evening outings.', daysAgo: 15, helpfulCount: 4 },
      { rating: 5, reviewerName: 'Mehedi Ahmed', text: 'Deep evergreen and charcoal check stands out nicely from typical red plaid flannels.', daysAgo: 22, helpfulCount: 5 },
      { rating: 5, reviewerName: 'Rayhan Hossain', text: 'Soft collar and thick cuff buttons never tug even when rolling sleeves to the forearm.', daysAgo: 28, helpfulCount: 3 },
    ],
  },
  {
    id: 'fashion-prod-017',
    slug: 'sunski-fiorella-polarized-uv400-acetate-sunglasses-black-slate',
    name: 'Sunski Fiorella Polarized UV400 Geometric Acetate Sunglasses (Black Slate)',
    sku: 'UT-SS-SUN-FIO',
    brand: 'Sunski',
    category: 'Eyewear & Accessories',
    price: 385,
    regularPrice: 495,
    stock: 34,
    weight: '45g',
    images: [
      'https://cdn.shopify.com/s/files/1/0797/7371/files/sunski_polarized_sunglasses_fiorella_black_slate_featured.jpg?width=900',
      'https://cdn.shopify.com/s/files/1/0797/7371/files/sunski_polarized_sunglasses_fiorella_black_slate_1.jpg?width=900',
      'https://cdn.shopify.com/s/files/1/0797/7371/files/sunski_polarized_sunglasses_fiorella_black_slate_2.jpg?width=900',
    ],
    shortDescription:
      'Modern beveled geometric sunglasses crafted in lightweight eco-acetate frame with polarized UV400 Slate lenses, anti-glare coating, and spring-hinged temples.',
    description: `Cutting sharp modern lines with gentle retro glamour, the Sunski Fiorella Sunglasses pair sculpted Black Acetate bevels with crisp Polarized Slate lenses. Offering full 100% UVA/UVB/UV400 glare filtration, they cut harsh road reflections, water shimmer, and midday glare without color distortion.

Ergonomic integrated nose pads and durable optical metal hinges keep the lightweight 28g frame perched comfortably through beach trips, highway drives, and sunny city strolls.

Key Highlights:
• Full UV400 Polarized Slate-Tinted Lenses Cut Harsh Road & Water Glare
• Lightweight Sculpted Black Eco-Acetate Geometric Frame (28g Total Weight)
• Durable Stainless-Steel 5-Barrel Hinges + Contoured Temple Tips
• Includes Microfiber Cleaning Pouch & Protective Storage Case`,
    tags: ['polarized sunglasses', 'uv400 eyewear', 'womens sunglasses', 'unisex shades', 'black acetate'],
    specifications: {
      FrameMaterial: 'Lightweight Sculpted Recycled Acetate',
      LensTech: 'CR-39 Polarized Anti-Glare Slate Tint',
      UVProtection: '100% UVA / UVB (UV400 Certified)',
      VisibleLight: '11% VLT — Ideal for Bright Sunny Days',
      Hinges: '5-Barrel Reinforced Optical Metal Hinges',
      BridgeFit: 'Universal Medium-Wide Face Fit',
      Included: 'Microfiber Drawstring Bag & Protective Case',
      Color: 'Gloss Black / Slate Lens',
    },
    soldCount: 74,
    sampleReviews: [
      { rating: 5, reviewerName: 'Sadia Tabassum', text: 'Polarized slate lenses erase windshield glare immediately on afternoon highway rides.', daysAgo: 1, helpfulCount: 11 },
      { rating: 5, reviewerName: 'Zerin Sultana', text: 'Geometric beveled bridge feels super fashionable without sliding down a smaller nose.', daysAgo: 2, helpfulCount: 8 },
      { rating: 5, reviewerName: 'Mahmudul Hasan', text: 'Featherlight weight leaves zero red marks beside nose pads after three hours outside.', daysAgo: 4, helpfulCount: 7 },
      { rating: 4, reviewerName: 'Farhana Karim', text: 'Slate lens tint keeps greens and blues crisp instead of turning the sky muddy brown.', daysAgo: 6, helpfulCount: 5 },
      { rating: 5, reviewerName: 'Anika Chowdhury', text: 'Hinges open with reassuring firm resistance rather than feeling loose.', daysAgo: 8, helpfulCount: 6 },
      { rating: 5, reviewerName: 'Tasnimul Alam', text: 'Included microfiber bag doubles nicely for quick screen & lens wiping.', daysAgo: 9, helpfulCount: 4 },
      { rating: 5, reviewerName: 'Nusrat Jahan', text: 'Flatters round and oval face shapes equally well with bold frame angles.', daysAgo: 11, helpfulCount: 6 },
      { rating: 5, reviewerName: 'Kazi Farhan', text: 'Even under blazing coastal sun my eyes stay relaxed without squinting.', daysAgo: 12, helpfulCount: 5 },
      { rating: 4, reviewerName: 'Maliha Hossain', text: 'Polished gloss black acetate looks classic with linen shirts and summer dresses.', daysAgo: 14, helpfulCount: 3 },
      { rating: 5, reviewerName: 'Tariq Anwar', text: 'Anti-reflective back coating keeps side reflections off the inner lens.', daysAgo: 15, helpfulCount: 4 },
      { rating: 5, reviewerName: 'Sumaiya Rahman', text: 'Fits comfortably above hairline when resting indoors at cafes.', daysAgo: 17, helpfulCount: 5 },
      { rating: 4, reviewerName: 'Rashedul Bari', text: 'Sturdy box case survived being tossed inside my commuter backpack daily.', daysAgo: 18, helpfulCount: 3 },
      { rating: 5, reviewerName: 'Rubina Begum', text: 'Crisp optical clarity with zero peripheral edge warping.', daysAgo: 20, helpfulCount: 4 },
      { rating: 5, reviewerName: 'Shafqat Ahmed', text: 'Temples curve gently behind the ear without squeezing sunglasses headaches.', daysAgo: 21, helpfulCount: 5 },
      { rating: 5, reviewerName: 'Tanjila Noor', text: 'Sleek modern frame gets compliments every sunny weekend.', daysAgo: 23, helpfulCount: 4 },
      { rating: 5, reviewerName: 'Nabil Chowdhury', text: 'Works nicely over varied bridge sizes without needing metal pad adjustments.', daysAgo: 24, helpfulCount: 3 },
      { rating: 4, reviewerName: 'Amina Islam', text: 'Gloss frame wipes clean smoothly from sunscreen smudges.', daysAgo: 26, helpfulCount: 3 },
      { rating: 5, reviewerName: 'Imtiaz Ali', text: 'Polarization test passed cleanly on car dashboards and phone angles.', daysAgo: 27, helpfulCount: 4 },
      { rating: 5, reviewerName: 'Priti Mondal', text: 'Zero distortion looking down steps while wearing polarized shades.', daysAgo: 29, helpfulCount: 3 },
      { rating: 5, reviewerName: 'Ruhul Amin', text: 'Exceptional lens optics and frame polish at an affordable everyday price.', daysAgo: 30, helpfulCount: 5 },
    ],
  },
  {
    id: 'fashion-prod-018',
    slug: 'taylor-stitch-foundation-full-grain-leather-belt-whiskey',
    name: 'Taylor Stitch Foundation Full-Grain Vegetable-Tanned Leather Belt (Whiskey)',
    sku: 'UT-TS-BLT-WHS',
    brand: 'Taylor Stitch',
    category: 'Belts & Leather Goods',
    price: 350,
    regularPrice: 450,
    stock: 29,
    weight: '230g',
    images: [
      'https://cdn.shopify.com/s/files/1/0070/1922/files/foundation-belt-in-whiskey-2402_001.jpg?width=900',
      'https://cdn.shopify.com/s/files/1/0070/1922/files/instock_m_q423_Foundation_Belt_Whiskey_006.jpg?width=900',
      'https://cdn.shopify.com/s/files/1/0070/1922/files/instock_m_q423_Foundation_Belt_Whiskey_007.jpg?width=900',
    ],
    shortDescription:
      'Single-piece 100% vegetable-tanned full-grain bridle leather dress and casual belt in warm Whiskey with solid cast antique brass roller buckle and burnished edges.',
    description: `Cut from a single thick slab of full-grain vegetable-tanned steerhide—never bonded layers or cardboard filler—the Taylor Stitch Foundation Belt ages with rich amber sheen over decades of wear. Its 1.5-inch width glides smoothly through denim jeans loops, fatigue cargos, and tailored cotton chinos alike.

Anchored by custom antique brass rivets, hand-beveled burnished edges, and a solid cast brass roller buckle, seven clean punched holes accommodate seasonal waist shifts seamlessly.

Key Highlights:
• One-Piece 100% Vegetable-Tanned Full-Grain Bridle Leather Strap (Zero Split Layers)
• Solid Cast Antique Brass Buckle with Heavy-Duty Twin Rivets
• Smooth Hand-Burnished & Beeswaxed Strap Edges
• Versatile 1.5-Inch Casual & Smart-Casual Width Fits Standard Pant Loops`,
    tags: ['leather belt', 'mens belt', 'whiskey leather', 'brass buckle', 'full grain belt'],
    specifications: {
      Leather: '100% Vegetable-Tanned Full-Grain Bridle Leather',
      Thickness: '4.0 mm Single-Slab Hide',
      Width: '1.5 Inches (38 mm)',
      Buckle: 'Solid Cast Antique Brass Roller Buckle',
      Fastening: 'Twin Rivet Construction + 7 Punched Holes',
      Edges: 'Hand-Beveled & Burnished Finish',
      Color: 'Whiskey Amber Brown',
    },
    soldCount: 44,
    sampleReviews: [
      { rating: 5, reviewerName: 'Shadman Karim', text: 'One solid slab of thick leather—never cracks or peels apart like glued department-store belts.', daysAgo: 5, helpfulCount: 7 },
      { rating: 5, reviewerName: 'Tahmidul Islam', text: 'Warm whiskey shade matches chestnut loafers and burnt copper boots almost identically.', daysAgo: 12, helpfulCount: 5 },
      { rating: 5, reviewerName: 'Arif Hossain', text: 'Solid brass buckle has satisfying heft and beveled edges glide easily past pant loops.', daysAgo: 21, helpfulCount: 4 },
    ],
  },
  {
    id: 'fashion-prod-019',
    slug: 'taylor-stitch-fireside-woven-fringe-plaid-scarf-eddy-tartan',
    name: 'Taylor Stitch Fireside Woven Fringe Plaid Scarf (Eddy Tartan)',
    sku: 'UT-TS-SCRF-PLD',
    brand: 'Taylor Stitch',
    category: 'Scarves & Headwear',
    price: 315,
    regularPrice: 410,
    stock: 24,
    weight: '210g',
    images: [
      'https://cdn.shopify.com/s/files/1/0070/1922/files/Q426_TheFiresideScarf-EddyPlaid_PDP_001.jpg?width=900',
      'https://cdn.shopify.com/s/files/1/0070/1922/files/Q426_TheFiresideScarf-EddyPlaid_PDP_002.jpg?width=900',
      'https://cdn.shopify.com/s/files/1/0070/1922/files/Q426_TheFiresideScarf-EddyPlaid_PDP_003.jpg?width=900',
    ],
    shortDescription:
      'Brushed heritage woven tartan scarf featuring soft yarn-dyed check motif, classic twisted tassel fringes, and generous drape for coats, blazers, or casual knits.',
    description: `Wrap winter chills in timeless heritage check with the Fireside Woven Plaid Scarf. Woven in a softly brushed yarn-dyed blend combining rich olive, rust, navy, and cream stripes, it adds effortless texture over dark wool coats, trench rainwear, and knit cardigans alike.

Generously proportioned at 72 by 13 inches with neatly twisted tassel fringes along both ends, it folds easily once around the neck or drapes open beneath blazer lapels.

Key Highlights:
• Softly Brushed Yarn-Dyed Tartan Check — Smooth Against Neck Skin
• Generous 72" × 13" Dimensions for Flexible Styling & Wrapping
• Classic Hand-Twisted Fringe Tassels at Both Ends
• Rich Earthy Eddy Plaid Palette Pairs Effortlessly with Neutrals`,
    tags: ['plaid scarf', 'winter scarf', 'tartan wrap', 'unisex scarf', 'cold weather accessory'],
    specifications: {
      Material: 'Brushed Soft Acrylic-Wool Touch Heritage Weave',
      Dimensions: '72 × 13 Inches (183 × 33 cm)',
      Ends: '3-Inch Classic Twisted Fringe Tassels',
      Pattern: 'Yarn-Dyed Eddy Heritage Tartan Plaid',
      Care: 'Dry Clean or Gentle Cold Hand Wash, Air Dry',
      Gender: 'Unisex Everyday Accessory',
      Color: 'Eddy Tartan (Olive / Rust / Cream)',
    },
    soldCount: 22,
    sampleReviews: [
      { rating: 5, reviewerName: 'Zakia Sultana', text: 'Ultra-soft brushed weave brings warmth immediately without irritating sensitive neck skin.', daysAgo: 7, helpfulCount: 5 },
      { rating: 5, reviewerName: 'Mizanur Rahman', text: 'Classic tartan shades spruce up a plain black winter coat right away.', daysAgo: 18, helpfulCount: 4 },
    ],
  },
  {
    id: 'fashion-prod-020',
    slug: 'tentree-vintage-elevation-embroidered-ball-cap-bark-brown',
    name: 'Tentree Vintage Elevation Embroidered Structured Ball Cap (Bark Brown)',
    sku: 'UT-TT-CAP-BRN',
    brand: 'Tentree',
    category: 'Scarves & Headwear',
    price: 275,
    regularPrice: 360,
    stock: 42,
    weight: '115g',
    images: [
      'https://cdn.shopify.com/s/files/1/2341/3995/files/Brown-Mid-profile-Ball-Cap-TAU6704-6584_3.png?width=900',
      'https://cdn.shopify.com/s/files/1/2341/3995/files/Brown-Mid-profile-Ball-Cap-TAU6704-6584_2.png?width=900',
      'https://cdn.shopify.com/s/files/1/2341/3995/files/Brown-Mid-profile-Ball-Cap-TAU6704-6584_1.png?width=900',
    ],
    shortDescription:
      'Mid-profile 6-panel washed organic cotton twill baseball cap in earthy Bark Brown with chain-stitched lakefront crest patch, curved brim, and adjustable brass strap.',
    description: `Cut in an easy mid-profile 6-panel crown from soft enzyme-washed organic cotton twill, the Tentree Vintage Elevation Ball Cap sits comfortably from the very first outing. Featuring a detailed embroidered mountain-lake heritage patch centered across the front panel and a pre-curved brim built from recycled brim plastic, it blocks midday glare with relaxed outdoor character.

Stitched ventilation eyelets keep airflow moving on warm walks while a subtle adjustable strap-back buckle customizes fit cleanly across head sizes.

Key Highlights:
• 100% Enzyme-Washed Organic Cotton Twill Crown with Breathable Sewn Eyelets
• Crisp Embroidered Mountain Crest Front Patch & Pre-Curved Shade Brim
• Mid-Profile Structured 6-Panel Crown Maintains Neat Dome Shape
• Adjustable Back Strap with Matte Buckle (One Size Fits Most 54–61 cm)`,
    tags: ['baseball cap', 'cotton cap', 'mens hat', 'unisex headwear', 'streetwear cap'],
    specifications: {
      Material: '100% Washed Organic Cotton Twill',
      Crown: 'Mid-Profile 6-Panel Unstructured-Soft Crown',
      Brim: 'Pre-Curved Visor with Recycled Core Insert',
      Closure: 'Adjustable Cotton Strap & Matte Metal Buckle',
      Details: 'Front Woven Embroidered Patch & Stitched Eyelets',
      Size: 'One Size Adjustable (54–61 cm)',
      Color: 'Bark Brown',
    },
    soldCount: 95,
    sampleReviews: [
      { rating: 5, reviewerName: 'Sajib Hossain', text: 'Mid-profile crown fits just right—neither stiff boxy trucker height nor crushed flat.', daysAgo: 1, helpfulCount: 10 },
      { rating: 5, reviewerName: 'Nayeem Ahmed', text: 'Warm bark brown washed twill pairs great with cream tees and olive cargos.', daysAgo: 2, helpfulCount: 7 },
      { rating: 5, reviewerName: 'Tania Islam', text: 'Embroidered front patch stitch density looks sharp right up close.', daysAgo: 4, helpfulCount: 6 },
      { rating: 4, reviewerName: 'Rashed Mia', text: 'Pre-curved brim arrived ready to wear without flattening weird at the edges.', daysAgo: 5, helpfulCount: 5 },
      { rating: 5, reviewerName: 'Hasibul Karim', text: 'Cotton sweatband stays soft against the forehead during humid afternoons.', daysAgo: 7, helpfulCount: 4 },
      { rating: 5, reviewerName: 'Foysal Rahman', text: 'Adjustable metal buckle tucks excess strap tail neatly into the slot.', daysAgo: 8, helpfulCount: 6 },
      { rating: 5, reviewerName: 'Zerin Akter', text: 'Stitched air eyelets actually keep your scalp cool outdoors.', daysAgo: 10, helpfulCount: 3 },
      { rating: 4, reviewerName: 'Kamrul Hasan', text: 'Washed finish resists showing dust spots after hiking trails.', daysAgo: 11, helpfulCount: 4 },
      { rating: 5, reviewerName: 'Saima Sultana', text: 'Great ponytail clearance above the strap back opening.', daysAgo: 13, helpfulCount: 5 },
      { rating: 5, reviewerName: 'Tanvir Alam', text: 'Lightweight crown doesn’t flatten hairstyles excessively.', daysAgo: 14, helpfulCount: 3 },
      { rating: 5, reviewerName: 'Mahfuz Khan', text: 'Solid inner seam taping gives clean polish inside the cap.', daysAgo: 16, helpfulCount: 4 },
      { rating: 4, reviewerName: 'Priti Chowdhury', text: 'Brim curve shields sun cleanly while driving.', daysAgo: 17, helpfulCount: 3 },
      { rating: 5, reviewerName: 'Imran Bari', text: 'Packed flat inside a weekend bag and popped straight back into shape.', daysAgo: 19, helpfulCount: 5 },
      { rating: 5, reviewerName: 'Anika Begum', text: 'Warm earthy shade works across all four seasons effortlessly.', daysAgo: 20, helpfulCount: 4 },
      { rating: 5, reviewerName: 'Tariqul Hasan', text: 'Soft matte clasp never snags hair when adjusting size.', daysAgo: 22, helpfulCount: 3 },
      { rating: 4, reviewerName: 'Rubina Das', text: 'Quick cold rinse kept the brim crisp without warping.', daysAgo: 23, helpfulCount: 4 },
      { rating: 5, reviewerName: 'Nabil Hossain', text: 'Six-panel front seam sits centered cleanly above the visor.', daysAgo: 25, helpfulCount: 3 },
      { rating: 5, reviewerName: 'Sabbir Uddin', text: 'Zero loose embroidery tails inside the front buckram.', daysAgo: 26, helpfulCount: 4 },
      { rating: 5, reviewerName: 'Mizanur Ali', text: 'Best casual everyday cap shape in my drawer.', daysAgo: 28, helpfulCount: 5 },
      { rating: 5, reviewerName: 'Farhana Noor', text: 'Gift-ready build with clean finishing everywhere.', daysAgo: 29, helpfulCount: 3 },
      { rating: 5, reviewerName: 'Saiful Ahmed', text: 'Comfortable all-day wear without squeezing temples.', daysAgo: 30, helpfulCount: 4 },
    ],
  },
];
