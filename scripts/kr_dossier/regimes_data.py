"""
Kaiserreich 1936 Europe — 27 Regimes & 55 States Master Demographic / Political Data.

All 1936 population figures are calibrated to historical interwar demographic baselines
adjusted for Kaiserreich 1936 borders (German Empire retaining Alsace-Lorraine & West
Prussia/Posen; Austria-Hungary intact; Ukraine/White Ruthenia/Baltic Duchy independent
under Reichspakt; Italy split into SRI / Italian Republic / Two Sicilies; Ottoman Empire
holding Anatolia + Levant/Mesopotamia; Russian State holding European Russia + Siberia).
"""

from __future__ import annotations

from typing import Any, Dict

# Verified European HOI3 Province IDs from provinces_topology_1936.json
STATE_HOI3_PROVINCE_IDS: Dict[str, int] = {
    # GER
    "ger_rhineland": 2257,       # Köln
    "ger_alsace": 2815,          # Strasbourg
    "ger_hanover": 1857,         # Hannover
    "ger_bavaria": 2952,         # München
    "ger_brandenburg": 1861,     # Berlin
    "ger_pomerania": 1742,       # Stettin
    "ger_west_prussia": 1626,    # Danzig
    "ger_silesia": 2153,         # Breslau
    "ger_east_prussia": 1527,    # Königsberg
    # COF
    "cof_paris": 2613,           # Paris
    "cof_normandy": 2482,        # Caen
    "cof_burgundy": 3214,        # Dijon
    "cof_aquitaine": 3479,       # Bordeaux
    "cof_provence": 4229,        # Marseille
    # UOB
    "uob_london": 1964,          # London
    "uob_midlands": 1522,        # Manchester
    "uob_scotland": 1128,        # Edinburgh
    # Western / Iberian / Alpine minors
    "ire_dublin": 1563,          # Dublin
    "hol_holland": 1910,         # Amsterdam
    "bel_flanders": 2311,        # Bruxelles
    "swi_alps": 3422,            # Bern
    "spr_madrid": 4540,          # Madrid
    "spr_catalonia": 4548,       # Barcelona
    "spr_andalusia": 5030,       # Sevilla
    "por_lisbon": 4644,          # Lisboa
    # Italian Peninsula
    "sri_piedmont": 3827,        # Torino
    "ita_lazio": 4549,           # Roma
    "sic_naples": 4765,          # Napoli
    "sic_sicily": 5233,          # Palermo
    # Austria-Hungary (Danubia)
    "aus_vienna": 3026,          # Wien
    "aus_bohemia": 2562,         # Praha
    "aus_slovakia": 3027,        # Bratislava
    "aus_hungary": 3164,         # Budapest
    "aus_illyria": 3633,         # Zagreb
    # Central & Eastern Europe
    "pol_warsaw": 1928,          # Warszawa
    "pol_krakow": 2445,          # Kraków
    "pol_east": 1986,            # Brzesc Litewski
    "ser_belgrade": 3912,        # Beograd
    "rom_bucharest": 3917,       # Bucuresti
    "rom_moldavia": 3306,        # Iasi
    "bul_sofia": 4371,           # Sofiya
    "gre_athens": 5076,          # Athina
    "ott_anatolia": 4503,        # Istanbul (Konstantiniyye)
    # Nordics & Oststaat
    "den_jutland": 1482,         # Copenhagen
    "nor_oslo": 812,             # Oslo
    "swe_stockholm": 862,        # Stockholm
    "fin_helsinki": 739,         # Helsinki
    "bat_riga": 1178,            # Riga
    "whr_minsk": 1694,           # Minsk
    "ukr_kiev": 2223,            # Kyiv
    "ukr_kharkov": 2401,         # Kharkov
    # Russian State (European Theater)
    "rus_petrograd": 782,        # Petrograd
    "rus_smolensk": 1536,        # Smolensk
    "rus_moscow": 1409,          # Moskva
    "rus_tsaritsyn": 2857,       # Tsaritsyn
}

# Calibrated 1936 Total Population per state (summed strictly into country theaterPopulation)
STATE_POPULATION_1936: Dict[str, int] = {
    # GER total = 68,900,000
    "ger_rhineland": 12_800_000,
    "ger_alsace": 2_250_000,
    "ger_hanover": 8_600_000,
    "ger_bavaria": 10_400_000,
    "ger_brandenburg": 13_450_000,
    "ger_pomerania": 4_100_000,
    "ger_west_prussia": 4_400_000,
    "ger_silesia": 9_400_000,
    "ger_east_prussia": 3_500_000,
    # COF total = 39,800,000
    "cof_paris": 12_600_000,
    "cof_normandy": 7_400_000,
    "cof_burgundy": 7_100_000,
    "cof_aquitaine": 6_300_000,
    "cof_provence": 6_400_000,
    # UOB total = 46,800,000
    "uob_london": 22_400_000,
    "uob_midlands": 19_400_000,
    "uob_scotland": 5_000_000,
    # Western / Iberian / Alpine
    "ire_dublin": 4_250_000,
    "hol_holland": 8_500_000,
    "bel_flanders": 8_300_000,
    "swi_alps": 4_160_000,
    "spr_madrid": 10_200_000,
    "spr_catalonia": 6_800_000,
    "spr_andalusia": 7_600_000,   # SPR total = 24,600,000
    "por_lisbon": 7_300_000,
    # Italy (3-way split, peninsula total = 42,800,000)
    "sri_piedmont": 15_400_000,
    "ita_lazio": 13_800_000,
    "sic_naples": 8_600_000,
    "sic_sicily": 5_000_000,      # SIC total = 13,600,000
    # Austria-Hungary (Danubia total = 52,800,000)
    "aus_vienna": 9_800_000,
    "aus_bohemia": 10_900_000,
    "aus_slovakia": 3_600_000,
    "aus_hungary": 15_200_000,
    "aus_illyria": 13_300_000,
    # Poland (KR Congress Poland + Podlasie = 20,400,000)
    "pol_warsaw": 8_900_000,
    "pol_krakow": 6_800_000,
    "pol_east": 4_700_000,
    # Balkans & Ottoman
    "ser_belgrade": 5_600_000,
    "rom_bucharest": 11_600_000,
    "rom_moldavia": 7_300_000,    # ROM total = 18,900,000
    "bul_sofia": 6_450_000,
    "gre_athens": 6_850_000,
    "ott_anatolia": 16_800_000,   # + off-map Levant/Mesopotamia 11,400,000 = 28,200,000
    # Nordics & Oststaat
    "den_jutland": 3_710_000,
    "nor_oslo": 2_890_000,
    "swe_stockholm": 6_250_000,
    "fin_helsinki": 3_600_000,
    "bat_riga": 5_900_000,
    "whr_minsk": 9_600_000,
    "ukr_kiev": 17_400_000,
    "ukr_kharkov": 14_400_000,    # UKR total = 31,800,000
    # Russian State (European theater = 62,400,000 + off-map Urals/Siberia 46,600,000 = 109,000,000)
    "rus_petrograd": 12_800_000,
    "rus_smolensk": 11_200_000,
    "rus_moscow": 24_600_000,
    "rus_tsaritsyn": 13_800_000,
}

CONSCRIPTION_RATES: Dict[str, Dict[str, Any]] = {
    "volunteer": {"name_zh": "志愿兵制", "factor": 0.015},
    "limited": {"name_zh": "有限征兵", "factor": 0.025},
    "extensive": {"name_zh": "广泛征兵", "factor": 0.050},
    "all_adults": {"name_zh": "全民动员", "factor": 0.100},
}

IDEOLOGY_ZH: Dict[str, str] = {
    "paternal_autocrat": "专制皇权",
    "authoritarian_democrat": "威权民主",
    "social_democrat": "社会民主",
    "syndicalist": "工团主义",
    "national_populist": "民族民粹",
}

FACTION_ZH: Dict[str, str] = {
    "reichspakt": "帝国公约 (Reichspakt)",
    "internationale": "第三国际 (Third Internationale)",
    "moscow_accord": "莫斯科协定 (Moscow Accord)",
    "donau": "多瑙河邦联 (Donau-Adriabund)",
    "entente": "协约国 (Entente)",
}

# Rich KR 1936 regime dossiers for all 27 countries
REGIME_PROFILES: Dict[str, Dict[str, Any]] = {
    "GER": {
        "name_en": "German Empire",
        "headOfGovernment": "库尔特·冯·施莱谢尔 / 保罗·冯·莱托-福尔贝克（竞逐中）",
        "chiefOfStaff": "路德维希·贝克",
        "rulingParty": "德意志中央党-保守派执政联盟",
        "conscriptionLaw": "limited",
        "economyLaw": "early_mob",
        "offMapNationalPopulation": 0,
        "offMapNote": "本资料聚焦欧洲本土；德属中非与东亚殖民地另计殖民行政区。",
        "rivals": ["COF", "UOB", "RUS"],
        "puppets": ["BAT", "WHR", "BEL"],
        "krLoreSummary_zh": "赢得第一次世界大战后的欧洲霸主，通过布列斯特条约建立东欧卫星国带，统治阿尔萨斯-洛林与西普鲁士。1936年初正面临柏林证交所崩盘（黑色星期一）与西东两线夹击。",
    },
    "COF": {
        "name_en": "Commune of France",
        "headOfGovernment": "莱昂·儒奥（总工会执行主席）",
        "chiefOfStaff": "莫里斯·甘末林",
        "rulingParty": "法国总工会（CGT · 工团正统派）",
        "conscriptionLaw": "limited",
        "economyLaw": "early_mob",
        "offMapNationalPopulation": 0,
        "offMapNote": "法国原殖民地由阿尔及尔流亡政权（法兰西国民政府）控制，公社仅辖欧洲本土。",
        "rivals": ["GER", "BEL", "AUS"],
        "puppets": [],
        "krLoreSummary_zh": "1919年革命诞生的第三国际核心，由各行业公社与总工会共治。1936年正筹备巴黎代表大会并重整机械化红军，誓言收复阿尔萨斯-洛林并向全欧输出革命。",
    },
    "UOB": {
        "name_en": "Union of Britain",
        "headOfGovernment": "菲利普·斯诺登（即将卸任，奥斯瓦尔德·莫斯利与阿瑟·霍纳竞逐）",
        "chiefOfStaff": "珀西·霍巴特",
        "rulingParty": "不列颠工会大会（TUC · 联邦自治派）",
        "conscriptionLaw": "limited",
        "economyLaw": "early_mob",
        "offMapNationalPopulation": 0,
        "offMapNote": "原大英帝国自治领已由加拿大王室流亡政府接管，联盟仅辖大不列颠岛。",
        "rivals": ["GER", "IRE", "POR"],
        "puppets": [],
        "krLoreSummary_zh": "1925年大罢工革命推翻温莎王朝后建立的工团共和国，继承了强大的不列颠工业基础与共和舰队，在英吉利海峡与北海抗衡德意志公海舰队。",
    },
    "RUS": {
        "name_en": "Russian State",
        "headOfGovernment": "鲍里斯·萨文科夫（俄罗斯民族元首）",
        "chiefOfStaff": "彼得·弗兰格尔",
        "rulingParty": "全俄人民共和党（NRPR · 国民民粹派）",
        "conscriptionLaw": "limited",
        "economyLaw": "early_mob",
        "offMapNationalPopulation": 46_600_000,
        "offMapNote": "欧洲战区4州占6240万，乌拉尔/西伯利亚/中亚本土另计4660万，全国总人口1.09亿。",
        "rivals": ["GER", "UKR", "WHR", "BAT", "FIN"],
        "puppets": [],
        "krLoreSummary_zh": "白军赢得俄国内战后在动荡中崛起的复仇主义强权。萨文科夫掌权后推行铁腕工业化与全军重整，誓言撕毁布列斯特条约、收复乌克兰与东欧故土。",
    },
    "AUS": {
        "name_en": "Austro-Hungarian Empire",
        "headOfGovernment": "奥托·恩德尔（帝国首相）",
        "chiefOfStaff": "欧根大公",
        "rulingParty": "基督教社会党（哈布斯堡宪政联盟）",
        "conscriptionLaw": "limited",
        "economyLaw": "civilian",
        "offMapNationalPopulation": 0,
        "offMapNote": "涵盖奥地利、波希米亚、斯洛伐克、匈牙利及伊利里亚全境多民族帝国。",
        "rivals": ["SER", "ROM", "SRI", "ITA"],
        "puppets": [],
        "krLoreSummary_zh": "在一战胜利中得以续存的哈布斯堡二元/多元帝国，卡尔一世正筹备1937年《十年妥协》谈判，在维护帝国统一与应对巴尔干/意大利威胁间寻求平衡。",
    },
    "SRI": {
        "name_en": "Socialist Republic of Italy",
        "headOfGovernment": "帕尔米罗·陶里亚蒂",
        "chiefOfStaff": "路易吉·隆哥",
        "rulingParty": "意大利工团联盟（USI）",
        "conscriptionLaw": "limited",
        "economyLaw": "early_mob",
        "offMapNationalPopulation": 0,
        "offMapNote": "掌控皮埃蒙特、热那亚与都灵重工业带，与中意、南意分庭抗礼。",
        "rivals": ["ITA", "SIC", "AUS"],
        "puppets": [],
        "krLoreSummary_zh": "扎根意大利北部工业三角区的工团主义政权，依托第三国际援助建立起精锐机械化赤卫军，以武力统一亚平宁半岛为首要目标。",
    },
    "ITA": {
        "name_en": "Italian Republic",
        "headOfGovernment": "伊塔洛·巴尔博",
        "chiefOfStaff": "马里奥·罗阿塔",
        "rulingParty": "国家民族主义阵线",
        "conscriptionLaw": "limited",
        "economyLaw": "civilian",
        "offMapNationalPopulation": 0,
        "offMapNote": "控制威尼托、伦巴第及中意大利核心地带，受奥匈影响但谋求自主复兴。",
        "rivals": ["SRI", "AUS"],
        "puppets": [],
        "krLoreSummary_zh": "一战解体后在奥匈监护下成立的意大利共和国，民族主义势力在巴尔博领导下迅速膨胀，既敌视北方工团，又企图摆脱维也纳束缚。",
    },
    "SIC": {
        "name_en": "Kingdom of the Two Sicilies",
        "headOfGovernment": "路易吉·斯图尔佐",
        "chiefOfStaff": "乔瓦尼·梅塞",
        "rulingParty": "西西里波旁保守党",
        "conscriptionLaw": "volunteer",
        "economyLaw": "civilian",
        "offMapNationalPopulation": 0,
        "offMapNote": "统治南意大利那不勒斯、西西里及撒丁海域要冲。",
        "rivals": ["SRI"],
        "puppets": [],
        "krLoreSummary_zh": "波旁王朝复辟建立的南意保守王国，控制地中海中部咽喉，与协约国和教廷保持紧密防务联系，警惕北方的工团南下。",
    },
    "UKR": {
        "name_en": "Ukrainian State",
        "headOfGovernment": "帕夫洛·斯科罗帕茨基（酋长）",
        "chiefOfStaff": "米哈伊洛·奥梅利亚诺维奇-帕夫连科",
        "rulingParty": "酋长国保守农地联盟",
        "conscriptionLaw": "limited",
        "economyLaw": "civilian",
        "offMapNationalPopulation": 0,
        "offMapNote": "德国在东欧最重要的粮仓与工业盾牌。",
        "rivals": ["RUS"],
        "puppets": [],
        "krLoreSummary_zh": "在德军刺刀下建立的乌克兰酋长国，坐拥黑土粮仓与顿巴斯煤铁基地。既是帝国公约东线支柱，也深受黑色星期一与内部民族/左翼暗流冲击。",
    },
    "POL": {
        "name_en": "Kingdom of Poland",
        "headOfGovernment": "瓦迪斯瓦夫·西科尔斯基（军政要员）",
        "chiefOfStaff": "瓦迪斯瓦夫·西科尔斯基",
        "rulingParty": "摄政委员会-君主立宪派",
        "conscriptionLaw": "limited",
        "economyLaw": "civilian",
        "offMapNationalPopulation": 0,
        "offMapNote": "辖华沙、小波兰与波德拉谢，西普鲁士与波兹南仍属德意志帝国。",
        "rivals": ["RUS"],
        "puppets": [],
        "krLoreSummary_zh": "一战后在德奥夹缝中复国的波兰摄政王国，名义上隶属帝国公约，但国内民族主义军官团与共和派始终谋求扩大自主权。",
    },
    "WHR": {
        "name_en": "White Ruthenia",
        "headOfGovernment": "瓦茨劳·拉斯托斯基",
        "chiefOfStaff": "斯坦尼斯劳·布拉克-巴拉霍维奇",
        "rulingParty": "白俄罗斯社会民主-保守联合政府",
        "conscriptionLaw": "limited",
        "economyLaw": "civilian",
        "offMapNationalPopulation": 0,
        "offMapNote": "扼守明斯克至斯摩棱斯克陆桥，直面莫斯科兵锋。",
        "rivals": ["RUS"],
        "puppets": [],
        "krLoreSummary_zh": "帝国公约在东欧中部设立的缓冲王国，承担迟滞俄军沿明斯克-华沙轴线西进的关键防务任务。",
    },
    "BAT": {
        "name_en": "United Baltic Duchy",
        "headOfGovernment": "阿道夫·弗里德里希公爵",
        "chiefOfStaff": "吕迪格·冯·德·戈尔茨",
        "rulingParty": "波罗的海德意志骑士团贵族院",
        "conscriptionLaw": "limited",
        "economyLaw": "civilian",
        "offMapNationalPopulation": 0,
        "offMapNote": "覆盖爱沙尼亚、拉脱维亚与库尔兰，由波罗的海德裔贵族主导。",
        "rivals": ["RUS"],
        "puppets": [],
        "krLoreSummary_zh": "德意志帝国在波罗的海东岸扶植的公国联邦，扼守彼得格勒外围海陆通道，但内部面临爱沙尼亚与拉脱维亚民族分离压力。",
    },
    "BEL": {
        "name_en": "Flanders-Wallonia",
        "headOfGovernment": "阿达尔伯特一世（普鲁士王子）",
        "chiefOfStaff": "维克多·范·斯特赖东克",
        "rulingParty": "天主教保守派执政联盟",
        "conscriptionLaw": "limited",
        "economyLaw": "civilian",
        "offMapNationalPopulation": 0,
        "offMapNote": "位于莱茵兰与巴黎公社之间，是西线施里芬通道核心。",
        "rivals": ["COF", "UOB"],
        "puppets": [],
        "krLoreSummary_zh": "一战后由德国重组的低地缓冲王国，重工业发达且紧邻法兰西公社边境，一旦二战爆发必首当其冲。",
    },
    "FIN": {
        "name_en": "Kingdom of Finland",
        "headOfGovernment": "佩尔·埃温德·斯温胡武德",
        "chiefOfStaff": "卡尔·古斯塔夫·曼纳海姆",
        "rulingParty": "芬兰民族联合党（亲德君主派）",
        "conscriptionLaw": "limited",
        "economyLaw": "civilian",
        "offMapNationalPopulation": 0,
        "offMapNote": "北翼牵制彼得格勒的帝国公约盟友。",
        "rivals": ["RUS"],
        "puppets": [],
        "krLoreSummary_zh": "在德军介入芬兰内战后建立的亲德王国，由曼纳海姆元帅打造精锐寒带森林防御军，守卫卡累利阿地峡。",
    },
    "OTT": {
        "name_en": "Ottoman Empire",
        "headOfGovernment": "穆斯塔法·凯末尔帕夏（大维齐尔）",
        "chiefOfStaff": "费夫齐·恰克马克",
        "rulingParty": "帝国复兴进步派（凯末尔改革派）",
        "conscriptionLaw": "limited",
        "economyLaw": "civilian",
        "offMapNationalPopulation": 11_400_000,
        "offMapNote": "欧洲/安纳托利亚核心1680万，黎凡特/叙利亚/美索不达米亚外省另计1140万，帝国总人口2820万。",
        "rivals": ["BUL", "GRE", "RUS"],
        "puppets": [],
        "krLoreSummary_zh": "挺过第一次世界大战的奥斯曼帝国正在大维齐尔凯末尔的强力集权改革下艰难续命，扼守博斯普鲁斯海峡并警惕阿拉伯起义与巴尔干动荡。",
    },
    "SPR": {
        "name_en": "Kingdom of Spain",
        "headOfGovernment": "阿方索十三世（王室危机中）",
        "chiefOfStaff": "何塞·桑胡尔霍",
        "rulingParty": "西班牙君主立宪保守联盟",
        "conscriptionLaw": "volunteer",
        "economyLaw": "civilian",
        "offMapNationalPopulation": 0,
        "offMapNote": "1936年尚维持形式统一，但卡洛斯派与全国劳工联盟（CNT-FAI）已濒临内战爆发。",
        "rivals": ["COF"],
        "puppets": [],
        "krLoreSummary_zh": "一战保持中立的西班牙波旁王国正陷入严重宪政与经济危机，王室派、卡洛斯派与无政府工团主义者随时可能引爆西班牙内战。",
    },
    "POR": {
        "name_en": "Kingdom of Portugal",
        "headOfGovernment": "安东尼奥·德·奥利维拉·萨拉查",
        "chiefOfStaff": "何塞·门德斯·诺顿·德·马托斯",
        "rulingParty": "正统主义君主联盟",
        "conscriptionLaw": "volunteer",
        "economyLaw": "civilian",
        "offMapNationalPopulation": 0,
        "offMapNote": "协约国在欧洲大陆的桥头堡（安哥拉/莫桑比克海外领另计）。",
        "rivals": ["COF", "UOB"],
        "puppets": [],
        "krLoreSummary_zh": "复辟的葡萄牙王国坚定站在协约国一边，为加拿大与流亡法军提供伊比利亚大西洋前进基地。",
    },
    "ROM": {
        "name_en": "Kingdom of Romania",
        "headOfGovernment": "科尔内留·泽莱亚·科德里亚努",
        "chiefOfStaff": "扬·安东内斯库",
        "rulingParty": "铁卫团（民族民粹派）",
        "conscriptionLaw": "limited",
        "economyLaw": "early_mob",
        "offMapNationalPopulation": 0,
        "offMapNote": "拥有普洛耶什蒂核心油田，对奥匈特兰西瓦尼亚与保加利亚多布罗加存有领土诉求。",
        "rivals": ["AUS", "BUL"],
        "puppets": [],
        "krLoreSummary_zh": "一战战败丢地后铁卫团上台的复仇主义王国，与塞尔维亚、希腊组成贝尔格莱德条约暗流，伺机收复特兰西瓦尼亚。",
    },
    "SER": {
        "name_en": "Kingdom of Serbia",
        "headOfGovernment": "米兰·斯托亚迪诺维奇",
        "chiefOfStaff": "佩塔尔·博约维奇",
        "rulingParty": "激进民族统一阵线",
        "conscriptionLaw": "limited",
        "economyLaw": "civilian",
        "offMapNationalPopulation": 0,
        "offMapNote": "领土受保加利亚与奥匈挤压，力图建立贝尔格莱德条约反攻巴尔干。",
        "rivals": ["BUL", "AUS"],
        "puppets": [],
        "krLoreSummary_zh": "虽在一战惨败沦为内陆小国，但塞尔维亚军政界复仇意志极为强烈，是第四次巴尔干战争的主要导火索。",
    },
    "BUL": {
        "name_en": "Tsardom of Bulgaria",
        "headOfGovernment": "格奥尔基·克约塞伊瓦诺夫",
        "chiefOfStaff": "尼古拉·热科夫",
        "rulingParty": "沙皇宪政保守派",
        "conscriptionLaw": "limited",
        "economyLaw": "civilian",
        "offMapNationalPopulation": 0,
        "offMapNote": "一战战胜后称霸巴尔干，占有马其顿、色雷斯与南多布罗加。",
        "rivals": ["SER", "ROM", "GRE", "OTT"],
        "puppets": [],
        "krLoreSummary_zh": "被称为“巴尔干普鲁士”的一战战胜国，四面环敌（塞、罗、希、奥斯曼），必须依靠精锐山地步兵与要塞线守住战果。",
    },
    "GRE": {
        "name_en": "Kingdom of Greece",
        "headOfGovernment": "扬尼斯·梅塔克萨斯",
        "chiefOfStaff": "亚历山德罗斯·帕帕戈斯",
        "rulingParty": "希腊王室保守派",
        "conscriptionLaw": "limited",
        "economyLaw": "civilian",
        "offMapNationalPopulation": 0,
        "offMapNote": "爱琴海沿岸与塞萨洛尼基防线，垂涎保加利亚西色雷斯与奥斯曼爱琴海岛屿。",
        "rivals": ["BUL", "OTT"],
        "puppets": [],
        "krLoreSummary_zh": "历经一战挫折的巴尔干海洋王国，正积极扩军并向塞尔维亚、罗马尼亚靠拢以对抗保加利亚霸权。",
    },
    "HOL": {
        "name_en": "Kingdom of the Netherlands",
        "headOfGovernment": "亨德里库斯·科莱因",
        "chiefOfStaff": "伊扎克·赖因德斯",
        "rulingParty": "反革命党-基督教联盟",
        "conscriptionLaw": "volunteer",
        "economyLaw": "civilian",
        "offMapNationalPopulation": 0,
        "offMapNote": "欧洲本土850万（荷属东印度殖民地另计）；国内工团暗流与德荷经贸依存并存。",
        "rivals": [],
        "puppets": [],
        "krLoreSummary_zh": "坚守武装中立的低地海上强国，拥有坚固的水道防线与精良轻巡舰队，在德国与不列颠联盟之间如履薄冰。",
    },
    "SWI": {
        "name_en": "Swiss Confederation",
        "headOfGovernment": "瑞士联邦委员会",
        "chiefOfStaff": "亨利·吉桑",
        "rulingParty": "自由民主党-联邦共识内阁",
        "conscriptionLaw": "limited",
        "economyLaw": "civilian",
        "offMapNationalPopulation": 0,
        "offMapNote": "阿尔卑斯国家堡垒，全民皆兵体制。",
        "rivals": ["COF"],
        "puppets": [],
        "krLoreSummary_zh": "武装中立的阿尔卑斯山国，因上萨瓦争议与法兰西公社关系紧张，依托三级山地要塞构成欧洲最难啃的骨头。",
    },
    "IRE": {
        "name_en": "Republic of Ireland",
        "headOfGovernment": "迈克尔·柯林斯（总统）",
        "chiefOfStaff": "理查德·马尔卡希",
        "rulingParty": "统一爱尔兰民族党",
        "conscriptionLaw": "limited",
        "economyLaw": "civilian",
        "offMapNationalPopulation": 0,
        "offMapNote": "1921年后实现全岛统一（含阿尔斯特），直面不列颠联盟海上威胁。",
        "rivals": ["UOB"],
        "puppets": [],
        "krLoreSummary_zh": "在迈克尔·柯林斯强力领导下完成全岛统一的共和国，在大西洋咽喉周旋于德意志帝国与不列颠联盟之间。",
    },
    "DEN": {
        "name_en": "Kingdom of Denmark",
        "headOfGovernment": "索瓦尔德·斯陶宁",
        "chiefOfStaff": "威廉·韦恩·普里奥尔",
        "rulingParty": "丹麦社会民主党",
        "conscriptionLaw": "volunteer",
        "economyLaw": "civilian",
        "offMapNationalPopulation": 0,
        "offMapNote": "扼守波罗的海出入北海的厄勒海峡咽喉。",
        "rivals": [],
        "puppets": [],
        "krLoreSummary_zh": "高度依赖德国贸易的北欧社民王国，在黑色星期一冲击下竭力维持北欧中立与海峡航运安全。",
    },
    "NOR": {
        "name_en": "Kingdom of Norway",
        "headOfGovernment": "约翰·尼高斯沃尔",
        "chiefOfStaff": "奥托·鲁格",
        "rulingParty": "挪威工党（社会民主派）",
        "conscriptionLaw": "volunteer",
        "economyLaw": "civilian",
        "offMapNationalPopulation": 0,
        "offMapNote": "掌控大西洋北部深水不冻港与瑞典铁矿外运航线。",
        "rivals": [],
        "puppets": [],
        "krLoreSummary_zh": "北欧海洋王国，国内左翼工运受不列颠联盟影响渐深，战略位置决定北海制海权归属。",
    },
    "SWE": {
        "name_en": "Kingdom of Sweden",
        "headOfGovernment": "佩尔·阿尔宾·汉松",
        "chiefOfStaff": "奥洛夫·特尔内尔",
        "rulingParty": "瑞典社会民主党",
        "conscriptionLaw": "volunteer",
        "economyLaw": "civilian",
        "offMapNationalPopulation": 0,
        "offMapNote": "欧洲最重要的高品位铁矿与精密军工供应国。",
        "rivals": [],
        "puppets": [],
        "krLoreSummary_zh": "北欧工业与军事中坚，依托博福斯火炮与优质铁矿在帝国公约与第三国际间维持高水平武装中立。",
    },
}
