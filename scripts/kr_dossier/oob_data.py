"""
Kaiserreich 1936 Europe — Complete 27-Nation Division-by-Division Order of Battle (OOB),
Naval Fleet OOB, and Air Wing OOB.

Uses 100% verified unit/brigade/ship/wing keys from the uploaded HOI3 `json/units.json`
schema (`infantry_brigade`, `horse_towed_support_brigade`, `truck_towed_support_brigade`,
`self_propelled_support_brigade`, `armor_brigade`, `light_armor_brigade`, `motorized_brigade`,
`bergsjaeger_brigade`, `cavalry_brigade`, `engineer_brigade`, `garrison_brigade`, `militia_brigade`,
`hq_brigade`, `battleship`, `battlecruiser`, `carrier`, `heavy_cruiser`, `light_cruiser`,
`destroyer`, `submarine`, `interceptor`, `cas`, `tactical_bomber`, `naval_bomber`).
"""

from __future__ import annotations

from typing import Any, Dict, List, Tuple

UNIT_TYPE_ZH: Dict[str, str] = {
    "hq_brigade": "司令部直属团",
    "infantry_brigade": "步兵团",
    "horse_towed_support_brigade": "骡马挽曳炮兵支援团",
    "truck_towed_support_brigade": "卡车牵引炮兵支援团",
    "self_propelled_support_brigade": "自行火炮支援团",
    "armor_brigade": "中型装甲团",
    "light_armor_brigade": "轻型装甲团",
    "motorized_brigade": "摩托化步兵团",
    "bergsjaeger_brigade": "山地步兵团",
    "cavalry_brigade": "骑兵团",
    "engineer_brigade": "工兵突击营",
    "garrison_brigade": "要塞卫戍团",
    "militia_brigade": "民兵卫队团",
    "battleship": "战列舰",
    "battlecruiser": "战列巡洋舰",
    "carrier": "航空母舰",
    "heavy_cruiser": "重巡洋舰",
    "light_cruiser": "轻巡洋舰",
    "destroyer": "驱逐舰分队",
    "submarine": "潜艇分队",
    "interceptor": "截击机联队",
    "cas": "近距俯冲轰炸机联队",
    "tactical_bomber": "战术轰炸机联队",
    "naval_bomber": "海军鱼雷轰炸机联队",
}

# Standard HOI3-compatible division templates with exact brigade composition & personnel
DIVISION_BLUEPRINTS: Dict[str, Dict[str, Any]] = {
    "infantry": {
        "manpower": 10_000,
        "brigades": [
            ("infantry_brigade", 1, "第1步兵团"),
            ("infantry_brigade", 1, "第2步兵团"),
            ("infantry_brigade", 1, "第3步兵团"),
            ("horse_towed_support_brigade", 1, "师属炮兵支援团"),
        ],
    },
    "infantry_fort": {
        "manpower": 10_500,
        "brigades": [
            ("infantry_brigade", 1, "第1守备步兵团"),
            ("infantry_brigade", 1, "第2守备步兵团"),
            ("garrison_brigade", 1, "要塞守备团"),
            ("engineer_brigade", 1, "工兵破障营"),
        ],
    },
    "armor": {
        "manpower": 8_500,
        "brigades": [
            ("armor_brigade", 1, "第1中型装甲团"),
            ("light_armor_brigade", 1, "轻型侦察装甲团"),
            ("motorized_brigade", 1, "装甲掷弹步兵团"),
            ("self_propelled_support_brigade", 1, "自行火炮营"),
        ],
    },
    "motorized": {
        "manpower": 9_500,
        "brigades": [
            ("motorized_brigade", 1, "第1摩托化步兵团"),
            ("motorized_brigade", 1, "第2摩托化步兵团"),
            ("light_armor_brigade", 0, "装甲侦察营"),
            ("truck_towed_support_brigade", 1, "摩托化炮兵团"),
        ],
    },
    "mountain": {
        "manpower": 9_000,
        "brigades": [
            ("bergsjaeger_brigade", 1, "第1山地猎兵团"),
            ("bergsjaeger_brigade", 1, "第2山地猎兵团"),
            ("bergsjaeger_brigade", 1, "第3山地猎兵团"),
            ("engineer_brigade", 1, "山地工兵营"),
        ],
    },
    "cavalry": {
        "manpower": 6_800,
        "brigades": [
            ("cavalry_brigade", 1, "第1骑兵团"),
            ("cavalry_brigade", 1, "第2骑兵团"),
            ("horse_towed_support_brigade", 0, "骑炮营"),
        ],
    },
    "garrison": {
        "manpower": 7_200,
        "brigades": [
            ("garrison_brigade", 1, "第1卫戍团"),
            ("garrison_brigade", 1, "第2卫戍团"),
            ("horse_towed_support_brigade", 0, "岸防/卫戍炮兵营"),
        ],
    },
    "militia": {
        "manpower": 7_500,
        "brigades": [
            ("militia_brigade", 0, "第1民兵旅"),
            ("militia_brigade", 0, "第2民兵旅"),
            ("infantry_brigade", 0, "骨干步兵团"),
        ],
    },
}

SHIP_MANPOWER: Dict[str, int] = {
    "battleship": 1_800,
    "battlecruiser": 1_450,
    "carrier": 1_700,
    "heavy_cruiser": 900,
    "light_cruiser": 650,
    "destroyer": 750,   # Flotilla (~4-5 destroyers)
    "submarine": 400,   # Flotilla (~5-6 boats)
}

AIR_WING_PERSONNEL = 1_200  # Ground crew + pilots per ~100-plane wing


def make_regiments(div_zh: str, div_en: str, blueprint_key: str, model_offset: int = 0) -> List[Dict[str, Any]]:
    bp = DIVISION_BLUEPRINTS[blueprint_key]
    regs: List[Dict[str, Any]] = []
    for idx, (utype, base_model, suffix_zh) in enumerate(bp["brigades"], start=1):
        regs.append(
            {
                "type": utype,
                "type_zh": UNIT_TYPE_ZH[utype],
                "name_zh": f"{div_zh} · {suffix_zh}",
                "name_en": f"{div_en} - Regt {idx} ({utype})",
                "historical_model": max(0, base_model + model_offset),
                "strength": 100,
            }
        )
    return regs


# Compact, authentic country-level OOB specifications across all 27 KR 1936 European countries
# Each country specifies:
#   theatres -> armies -> corps -> divisions: (name_zh, name_en, archetype, state_id, exp, readiness, is_reserve, optional_commander_id)
#   navy -> list of fleets: (name_zh, name_en, base_state, commander_id, ships: [(type, name_zh, name_en, model)])
#   air -> list of air fleets: (name_zh, name_en, base_state, commander_id, wings: [(type, name_zh, count, model)])

COUNTRY_OOB_SPECS: Dict[str, Dict[str, Any]] = {
    "GER": {
        "model_offset": 1,
        "theatres": [
            {
                "name_zh": "西部最高统帅部 (Oberkommando West)",
                "name_en": "Oberkommando West",
                "state_id": "ger_rhineland",
                "commander_id": "hoi3_335",
                "armies": [
                    {
                        "name_zh": "帝国第1集团军（莱茵兰-阿尔萨斯防务群）",
                        "name_en": "1. Kaiserliche Armee",
                        "state_id": "ger_alsace",
                        "commander_id": "hoi3_316",
                        "corps": [
                            {
                                "name_zh": "帝国第15军（鲁登道夫防线守备军）",
                                "name_en": "XV. Armeekorps",
                                "state_id": "ger_alsace",
                                "commander_id": "hoi3_354",
                                "divisions": [
                                    ("帝国第15要塞步兵师", "15. Festungs-Infanterie-Division", "infantry_fort", "ger_alsace", 22, 1.0, False, None),
                                    ("帝国第25步兵师", "25. Infanterie-Division", "infantry", "ger_alsace", 18, 1.0, False, None),
                                    ("帝国第33步兵师", "33. Infanterie-Division", "infantry", "ger_alsace", 18, 1.0, False, None),
                                    ("帝国第35步兵师（巴登）", "35. Infanterie-Division (Baden)", "infantry_fort", "ger_alsace", 16, 0.95, False, None),
                                    ("帝国第5巴伐利亚山地猎兵师", "5. Gebirgs-Division", "mountain", "ger_alsace", 20, 1.0, False, None),
                                ],
                            },
                            {
                                "name_zh": "帝国第6军（莱茵兰野战军）",
                                "name_en": "VI. Armeekorps",
                                "state_id": "ger_rhineland",
                                "commander_id": "hoi3_334",
                                "divisions": [
                                    ("帝国第6步兵师（威斯特伐利亚）", "6. Infanterie-Division", "infantry", "ger_rhineland", 18, 1.0, False, None),
                                    ("帝国第16步兵师", "16. Infanterie-Division", "infantry", "ger_rhineland", 15, 0.95, False, None),
                                    ("帝国第26步兵师（莱茵兰）", "26. Infanterie-Division", "infantry", "ger_rhineland", 16, 0.95, False, None),
                                    ("帝国第34要塞步兵师", "34. Infanterie-Division", "infantry_fort", "ger_rhineland", 14, 0.9, False, None),
                                    ("帝国第2装甲师（科隆集群）", "2. Panzer-Division", "armor", "ger_rhineland", 26, 1.0, False, "hoi3_85"),
                                ],
                            },
                            {
                                "name_zh": "帝国第7军（巴伐利亚与阿尔卑斯军）",
                                "name_en": "VII. Armeekorps",
                                "state_id": "ger_bavaria",
                                "commander_id": "hoi3_189",
                                "divisions": [
                                    ("皇家巴伐利亚第7步兵师", "7. Kgl. Bayr. Infanterie-Division", "infantry", "ger_bavaria", 18, 1.0, False, None),
                                    ("帝国第1山地猎兵师（巴伐利亚）", "1. Gebirgs-Division", "mountain", "ger_bavaria", 26, 1.0, False, "hoi3_49"),
                                    ("帝国第10步兵师（雷根斯堡）", "10. Infanterie-Division", "infantry", "ger_bavaria", 15, 0.95, False, None),
                                    ("帝国第17步兵师（纽伦堡）", "17. Infanterie-Division", "infantry", "ger_bavaria", 14, 0.9, False, None),
                                ],
                            },
                        ],
                    },
                    {
                        "name_zh": "帝国第2集团军（北部机动预备群）",
                        "name_en": "2. Kaiserliche Armee",
                        "state_id": "ger_hanover",
                        "commander_id": "hoi3_272",
                        "corps": [
                            {
                                "name_zh": "帝国第10军（汉诺威-北海防卫军）",
                                "name_en": "X. Armeekorps",
                                "state_id": "ger_hanover",
                                "commander_id": "hoi3_351",
                                "divisions": [
                                    ("帝国第7摩托化突击师", "7. Motorisierte Infanterie-Division", "motorized", "ger_hanover", 25, 1.0, False, "hoi3_230"),
                                    ("帝国第19步兵师（汉诺威）", "19. Infanterie-Division", "infantry", "ger_hanover", 16, 0.95, False, None),
                                    ("帝国第20摩托化步兵师（汉堡）", "20. Motorisierte Division", "motorized", "ger_hanover", 18, 0.95, False, None),
                                    ("帝国第22海岸防卫步兵师（不来梅）", "22. Infanterie-Division", "garrison", "ger_hanover", 15, 0.9, False, None),
                                ],
                            },
                        ],
                    },
                ],
            },
            {
                "name_zh": "东部最高统帅部 (Oberkommando Ost)",
                "name_en": "Oberkommando Ost",
                "state_id": "ger_brandenburg",
                "commander_id": "hoi3_279",
                "armies": [
                    {
                        "name_zh": "帝国第3集团军（勃兰登堡中央装甲预备群）",
                        "name_en": "3. Kaiserliche Armee",
                        "state_id": "ger_brandenburg",
                        "commander_id": "hoi3_324",
                        "corps": [
                            {
                                "name_zh": "帝国第16装甲突击军（古德里安集群）",
                                "name_en": "XVI. Panzerkorps",
                                "state_id": "ger_brandenburg",
                                "commander_id": "hoi3_94",
                                "divisions": [
                                    ("帝国第1近卫装甲师（柏林）", "1. Garde-Panzer-Division", "armor", "ger_brandenburg", 30, 1.0, False, "hoi3_140"),
                                    ("帝国第3装甲师（勃兰登堡）", "3. Panzer-Division", "armor", "ger_brandenburg", 26, 1.0, False, "hoi3_323"),
                                    ("帝国第3近卫步兵师（波茨坦）", "3. Garde-Infanterie-Division", "infantry", "ger_brandenburg", 24, 1.0, False, "hoi3_503"),
                                    ("帝国第23步兵师（柏林卫戍）", "23. Infanterie-Division", "infantry", "ger_brandenburg", 18, 1.0, False, None),
                                    ("帝国第1空降猎兵师（筹编精锐）", "1. Fallschirmjäger-Division", "mountain", "ger_brandenburg", 25, 0.95, False, "hoi3_260"),
                                ],
                            },
                            {
                                "name_zh": "帝国第2军（波美拉尼亚军）",
                                "name_en": "II. Armeekorps",
                                "state_id": "ger_pomerania",
                                "commander_id": "hoi3_215",
                                "divisions": [
                                    ("帝国第2摩托化步兵师（什切青）", "2. Motorisierte Infanterie-Division", "motorized", "ger_pomerania", 18, 0.95, False, None),
                                    ("帝国第12步兵师（梅克伦堡）", "12. Infanterie-Division", "infantry", "ger_pomerania", 15, 0.9, False, None),
                                ],
                            },
                        ],
                    },
                    {
                        "name_zh": "帝国第4集团军（普鲁士-西里西亚东线盾牌）",
                        "name_en": "4. Kaiserliche Armee",
                        "state_id": "ger_west_prussia",
                        "commander_id": "hoi3_311",
                        "corps": [
                            {
                                "name_zh": "帝国第1军（东普鲁士军）",
                                "name_en": "I. Armeekorps",
                                "state_id": "ger_east_prussia",
                                "commander_id": "hoi3_314",
                                "divisions": [
                                    ("东普鲁士第1步兵师（柯尼斯堡）", "1. Ostpreußische Infanterie-Division", "infantry", "ger_east_prussia", 22, 1.0, False, None),
                                    ("帝国第11步兵师（阿伦施泰因）", "11. Infanterie-Division", "infantry", "ger_east_prussia", 18, 1.0, False, None),
                                    ("帝国第1皇家骑兵旅（东普鲁士）", "1. Kavallerie-Division", "cavalry", "ger_east_prussia", 20, 1.0, False, "hoi3_322"),
                                ],
                            },
                            {
                                "name_zh": "帝国第8装甲步兵军（西普鲁士-西里西亚）",
                                "name_en": "VIII. Armeekorps",
                                "state_id": "ger_silesia",
                                "commander_id": "hoi3_310",
                                "divisions": [
                                    ("帝国第4装甲师（但泽-西普鲁士）", "4. Panzer-Division", "armor", "ger_west_prussia", 24, 1.0, False, "hoi3_202"),
                                    ("西普鲁士第32步兵师（但泽）", "32. Infanterie-Division", "infantry", "ger_west_prussia", 16, 0.95, False, None),
                                    ("帝国第5装甲师（布雷斯劳）", "5. Panzer-Division", "armor", "ger_silesia", 24, 1.0, False, None),
                                    ("西里西亚第8步兵师", "8. Schlesische Infanterie-Division", "infantry", "ger_silesia", 18, 1.0, False, "hoi3_33"),
                                    ("西里西亚第28步兵师", "28. Infanterie-Division", "infantry", "ger_silesia", 15, 0.95, False, None),
                                ],
                            },
                        ],
                    },
                ],
            },
        ],
        "navy": [
            {
                "name_zh": "德意志帝国公海舰队主力 (Hochseeflotte)",
                "name_en": "Kaiserliche Hochseeflotte",
                "base_state": "ger_hanover",
                "commander_id": "hoi3_409",
                "ships": [
                    ("battleship", "皇帝级战列舰 · 威廉大帝号", "SMS Kaiser Wilhelm der Große", 2),
                    ("battleship", "巴伐利亚级战列舰 · 巴伐利亚号", "SMS Bayern", 2),
                    ("battleship", "巴伐利亚级战列舰 · 巴登号", "SMS Baden", 2),
                    ("battlecruiser", "马肯森级战巡 · 马肯森号", "SMS Mackensen", 2),
                    ("battlecruiser", "约克级战巡 · 格奈森瑙号", "SMS Gneisenau", 2),
                    ("carrier", "帝国第1航空母舰 · 齐柏林伯爵号", "SMS Graf Zeppelin", 1),
                    ("heavy_cruiser", "希佩尔级重巡 · 欧根亲王号", "SMS Prinz Eugen", 2),
                    ("heavy_cruiser", "希佩尔级重巡 · 布吕歇尔号", "SMS Blücher", 2),
                    ("light_cruiser", "柯尼斯堡级轻巡 · 柯尼斯堡号", "SMS Königsberg", 2),
                    ("light_cruiser", "莱比锡级轻巡 · 纽伦堡号", "SMS Nürnberg", 2),
                    ("destroyer", "北海第1驱逐舰分队", "1. Zerstörer-Flottille", 2),
                    ("destroyer", "北海第2驱逐舰分队", "2. Zerstörer-Flottille", 2),
                    ("destroyer", "北海第3驱逐舰分队", "3. Zerstörer-Flottille", 2),
                ],
            },
            {
                "name_zh": "帝国波罗的海分舰队与大西洋U艇集群",
                "name_en": "Ostseegeschwader & U-Bootwaffe",
                "base_state": "ger_west_prussia",
                "commander_id": "hoi3_389",
                "ships": [
                    ("heavy_cruiser", "施佩伯爵号装甲舰", "SMS Admiral Graf Spee", 2),
                    ("light_cruiser", "埃姆登号轻巡洋舰", "SMS Emden", 2),
                    ("destroyer", "波罗的海第4驱逐舰分队", "4. Zerstörer-Flottille", 1),
                    ("submarine", "帝国第1远洋U艇分队", "1. U-Boots-Flottille", 2),
                    ("submarine", "帝国第2远洋U艇分队", "2. U-Boots-Flottille", 2),
                    ("submarine", "帝国第3北海U艇分队", "3. U-Boots-Flottille", 2),
                ],
            },
        ],
        "air": [
            {
                "name_zh": "帝国第1航空队（柏林-东线制空集群）",
                "name_en": "Luftflotte 1 (Berlin)",
                "base_state": "ger_brandenburg",
                "commander_id": "hoi3_451",
                "wings": [
                    ("interceptor", "第1帝国战斗机联队 (JG 1)", 120, 1),
                    ("tactical_bomber", "第1帝国战术轰炸机联队 (KG 1)", 80, 1),
                ],
            },
            {
                "name_zh": "帝国西部第2航空队（莱茵兰-阿尔萨斯支援群）",
                "name_en": "Luftflotte 2 (West)",
                "base_state": "ger_rhineland",
                "commander_id": "hoi3_479",
                "wings": [
                    ("interceptor", "第2里希特霍芬战斗机联队 (JG 2)", 100, 1),
                    ("cas", "第1俯冲轰炸机联队 (StG 1)", 90, 1),
                    ("tactical_bomber", "第2西部轰炸机联队 (KG 2)", 70, 1),
                ],
            },
        ],
    },
    "COF": {
        "model_offset": 1,
        "theatres": [
            {
                "name_zh": "法兰西公社东北总司令部 (Commandement du Nord-Est)",
                "name_en": "Commandement du Nord-Est",
                "state_id": "cof_paris",
                "commander_id": "kr_cof_gamelin",
                "armies": [
                    {
                        "name_zh": "公社第1人民野战集团军（香槟-勃艮第突击群）",
                        "name_en": "1ère Armée Populaire",
                        "state_id": "cof_burgundy",
                        "commander_id": "kr_cof_makhno",
                        "corps": [
                            {
                                "name_zh": "公社第1机械化装甲突击军（马赫诺-德莱斯特朗集群）",
                                "name_en": "1er Corps Blindé Communard",
                                "state_id": "cof_burgundy",
                                "commander_id": "kr_cof_delestraint",
                                "divisions": [
                                    ("公社第1轻重混成装甲师", "1ère Division Cuirassée", "armor", "cof_burgundy", 26, 1.0, False, None),
                                    ("公社第2突破装甲师", "2ème Division Blindée", "armor", "cof_burgundy", 24, 1.0, False, None),
                                    ("公社第1黑军摩托化突击师", "1ère Division Motorisée Makhno", "motorized", "cof_burgundy", 26, 1.0, False, None),
                                    ("公社第3勃艮第要塞步兵师", "3ème Division d'Infanterie", "infantry_fort", "cof_burgundy", 18, 1.0, False, None),
                                    ("公社第7香槟步兵师", "7ème Division d'Infanterie", "infantry", "cof_burgundy", 16, 0.95, False, None),
                                    ("公社第11洛林复仇步兵师", "11ème Division de Fer", "infantry", "cof_burgundy", 20, 1.0, False, None),
                                ],
                            },
                            {
                                "name_zh": "巴黎总工会近卫军团（巴黎核心防区）",
                                "name_en": "Corps de la Garde de Paris",
                                "state_id": "cof_paris",
                                "commander_id": "hoi3_10342",
                                "divisions": [
                                    ("巴黎公社第1赤卫装甲师", "1ère Division de la Garde Rouge", "armor", "cof_paris", 24, 1.0, False, "hoi3_10393"),
                                    ("巴黎公社第2工团摩托化师", "2ème Division Motorisée CGT", "motorized", "cof_paris", 20, 1.0, False, None),
                                    ("巴黎卫戍第1人民步兵师", "1ère Division de Paris", "infantry", "cof_paris", 18, 1.0, False, "kr_cof_rol_tanguy"),
                                    ("公社第4北部矿工步兵师", "4ème Division du Nord", "infantry", "cof_paris", 16, 0.95, False, None),
                                    ("公社第5皮卡第步兵师", "5ème Division de Picardie", "infantry", "cof_paris", 15, 0.95, False, None),
                                    ("公社第9法兰西岛预备步兵师", "9ème Division de Réserve", "infantry", "cof_paris", 12, 0.85, True, None),
                                ],
                            },
                        ],
                    },
                    {
                        "name_zh": "公社第2人民野战集团军（大西洋与地中海战区）",
                        "name_en": "2ème Armée Populaire",
                        "state_id": "cof_normandy",
                        "commander_id": "hoi3_24082",
                        "corps": [
                            {
                                "name_zh": "西部大西洋海防军（诺曼底-阿基坦）",
                                "name_en": "Corps de l'Atlantique",
                                "state_id": "cof_normandy",
                                "commander_id": "hoi3_24132",
                                "divisions": [
                                    ("诺曼底第6摩托化步兵师", "6ème Division Motorisée de Normandie", "motorized", "cof_normandy", 16, 0.95, False, None),
                                    ("布列塔尼第8海防步兵师", "8ème Division de Bretagne", "infantry", "cof_normandy", 14, 0.9, False, None),
                                    ("加来海峡要塞守备师", "Division de Garnison du Pas-de-Calais", "garrison", "cof_normandy", 14, 0.9, False, None),
                                    ("波尔多第12阿基坦步兵师", "12ème Division d'Aquitaine", "infantry", "cof_aquitaine", 14, 0.9, False, None),
                                    ("比利牛斯第14边境步兵师", "14ème Division des Pyrénées", "infantry", "cof_aquitaine", 14, 0.9, False, None),
                                    ("图卢兹人民民兵预备师", "Division de Milice de Toulouse", "militia", "cof_aquitaine", 10, 0.85, True, None),
                                ],
                            },
                            {
                                "name_zh": "阿尔卑斯-普罗旺斯南部军团",
                                "name_en": "Corps des Alpes et Provence",
                                "state_id": "cof_provence",
                                "commander_id": None,
                                "divisions": [
                                    ("阿尔卑斯第27山地猎兵师", "27ème Division d'Infanterie Alpine", "mountain", "cof_provence", 22, 1.0, False, None),
                                    ("萨瓦第28山地步兵师", "28ème Division Alpine", "mountain", "cof_provence", 18, 0.95, False, None),
                                    ("马赛第15公社步兵师", "15ème Division de Marseille", "infantry", "cof_provence", 16, 0.95, False, None),
                                    ("里昂第16重工步兵师", "16ème Division de Lyon", "infantry", "cof_provence", 16, 0.95, False, None),
                                    ("土伦海岸防卫师", "Division Côtière de Toulon", "garrison", "cof_provence", 12, 0.9, False, None),
                                ],
                            },
                        ],
                    },
                ],
            }
        ],
        "navy": [
            {
                "name_zh": "法兰西公社大西洋与地中海红海军 (Marine Communarde)",
                "name_en": "Marine Communarde",
                "base_state": "cof_provence",
                "commander_id": "kr_cof_marty",
                "ships": [
                    ("battleship", "公社级战列舰 · 巴黎公社号", "CFS Commune de Paris", 2),
                    ("battleship", "公社级战列舰 · 雅各宾号", "CFS Jacobin", 1),
                    ("battlecruiser", "敦刻尔克级战巡 · 巴贝夫号", "CFS Gracchus Babeuf", 2),
                    ("carrier", "人民航母 · 贝阿恩号", "CFS Béarn", 1),
                    ("heavy_cruiser", "马赛号重巡洋舰", "CFS Marseille", 2),
                    ("light_cruiser", "拉加利索尼埃号轻巡洋舰", "CFS La Galissonnière", 2),
                    ("destroyer", "地中海第1驱逐舰分队", "1ère Flottille de Contre-Torpilleurs", 2),
                    ("destroyer", "大西洋第2驱逐舰分队", "2ème Flottille de Contre-Torpilleurs", 2),
                    ("submarine", "公社第1破交潜艇分队", "1ère Flottille de Sous-Marins", 2),
                    ("submarine", "公社第2地中海潜艇分队", "2ème Flottille de Sous-Marins", 2),
                ],
            }
        ],
        "air": [
            {
                "name_zh": "公社人民空军第1航空军（巴黎-香槟）",
                "name_en": "1ère Armée Aérienne Populaire",
                "base_state": "cof_paris",
                "commander_id": "hoi3_24187",
                "wings": [
                    ("interceptor", "巴黎公社第1截击机联队", 110, 1),
                    ("cas", "香槟近距支援机联队", 80, 1),
                    ("tactical_bomber", "公社第1轰炸机联队", 70, 1),
                ],
            },
            {
                "name_zh": "公社战略轰炸航空团（马赛-勃艮第）",
                "name_en": "Groupement de Bombardement",
                "base_state": "cof_burgundy",
                "commander_id": "hoi3_24219",
                "wings": [
                    ("interceptor", "勃艮第前线战斗机联队", 80, 1),
                    ("tactical_bomber", "莱茵河轰炸机联队", 60, 1),
                ],
            },
        ],
    },
    "UOB": {
        "model_offset": 1,
        "theatres": [
            {
                "name_zh": "不列颠联盟共和陆军总部 (Republican Army HQ)",
                "name_en": "Republican Army High Command",
                "state_id": "uob_london",
                "commander_id": "kr_uob_hobart",
                "armies": [
                    {
                        "name_zh": "不列颠欧陆远征集团军（伦敦-南部）",
                        "name_en": "British Continental Expeditionary Army",
                        "state_id": "uob_london",
                        "commander_id": "hoi3_1237",
                        "corps": [
                            {
                                "name_zh": "共和第1快速装甲军（霍巴特-克罗克集群）",
                                "name_en": "1st Republican Armoured Corps",
                                "state_id": "uob_london",
                                "commander_id": "hoi3_1085",
                                "divisions": [
                                    ("共和第1近卫装甲师（伦敦）", "1st Republican Armoured Division", "armor", "uob_london", 26, 1.0, False, None),
                                    ("共和第2巡洋装甲师", "2nd Cruiser Armoured Division", "armor", "uob_london", 22, 1.0, False, "hoi3_1216"),
                                    ("共和第1摩托化突击师", "1st Republican Motorised Division", "motorized", "uob_london", 20, 1.0, False, "hoi3_1170"),
                                    ("共和第1两栖特种旅（劳伦斯纵队）", "1st Special Operations Brigade", "mountain", "uob_london", 28, 1.0, False, "kr_uob_lawrence"),
                                    ("共和第1空降突击师", "1st Republican Airborne Division", "mountain", "uob_london", 22, 0.95, False, "hoi3_1131"),
                                    ("伦敦工人步兵第3师", "3rd London Infantry Division", "infantry", "uob_london", 16, 0.95, False, "hoi3_1099"),
                                ],
                            },
                            {
                                "name_zh": "米德兰兹工业防卫军（曼彻斯特-威尔士）",
                                "name_en": "Midlands & Welsh Corps",
                                "state_id": "uob_midlands",
                                "commander_id": "kr_uob_wintringham",
                                "divisions": [
                                    ("曼彻斯特第4步兵师", "4th Manchester Infantry Division", "infantry", "uob_midlands", 16, 0.95, False, None),
                                    ("南威尔士矿工第5步兵师", "5th Welsh Miners Division", "infantry", "uob_midlands", 18, 1.0, False, None),
                                    ("约克郡第6摩托化步兵师", "6th Yorkshire Motorised Division", "motorized", "uob_midlands", 15, 0.95, False, None),
                                    ("利物浦海防第7步兵师", "7th Merseyside Division", "infantry", "uob_midlands", 14, 0.9, False, None),
                                    ("伯明翰工团自卫民兵师", "Birmingham TUC Militia Division", "militia", "uob_midlands", 12, 0.85, True, None),
                                ],
                            },
                            {
                                "name_zh": "苏格兰高地军（爱丁堡-格拉斯哥）",
                                "name_en": "Scottish Highland Corps",
                                "state_id": "uob_scotland",
                                "commander_id": "hoi3_1239",
                                "divisions": [
                                    ("克莱德第51高地步兵师", "51st Highland Republican Division", "mountain", "uob_scotland", 20, 1.0, False, None),
                                    ("爱丁堡第52步兵师", "52nd Lowland Infantry Division", "infantry", "uob_scotland", 16, 0.95, False, None),
                                    ("斯卡帕湾海军基地守备师", "Scapa Flow Garrison Division", "garrison", "uob_scotland", 14, 0.95, False, None),
                                    ("苏格兰人民民兵第2师", "2nd Scottish Militia Division", "militia", "uob_scotland", 10, 0.85, True, None),
                                ],
                            },
                        ],
                    }
                ],
            }
        ],
        "navy": [
            {
                "name_zh": "不列颠共和海军本土舰队 (Republican Home Fleet)",
                "name_en": "Republican Home Fleet",
                "base_state": "uob_london",
                "commander_id": "kr_uob_tovey",
                "ships": [
                    ("battleship", "共和战列舰 · 革命号", "RNS Revolution", 2),
                    ("battleship", "共和战列舰 · 纳尔逊号", "RNS Nelson", 2),
                    ("battleship", "共和战列舰 · 罗德尼号", "RNS Rodney", 2),
                    ("battlecruiser", "共和战巡 · 宪章派号", "RNS Chartist", 2),
                    ("carrier", "共和航母 · 皇家方舟号（改名人民方舟）", "RNS People's Ark", 2),
                    ("carrier", "共和航母 · 勇敢号", "RNS Courageous", 1),
                    ("heavy_cruiser", "肯特号重巡洋舰", "RNS Kent", 2),
                    ("heavy_cruiser", "萨福克号重巡洋舰", "RNS Suffolk", 2),
                    ("light_cruiser", "南安普敦号轻巡洋舰", "RNS Southampton", 2),
                    ("light_cruiser", "格拉斯哥号轻巡洋舰", "RNS Glasgow", 2),
                    ("destroyer", "海峡第1驱逐舰分队", "1st Channel Destroyer Flotilla", 2),
                    ("destroyer", "北海第2驱逐舰分队", "2nd North Sea Destroyer Flotilla", 2),
                    ("destroyer", "大西洋第3驱逐舰分队", "3rd Atlantic Destroyer Flotilla", 2),
                    ("submarine", "共和第1潜艇分队", "1st Republican Submarine Flotilla", 2),
                ],
            }
        ],
        "air": [
            {
                "name_zh": "不列颠共和空军战斗机司令部",
                "name_en": "Republican Fighter Command",
                "base_state": "uob_london",
                "commander_id": "kr_uob_dowding",
                "wings": [
                    ("interceptor", "伦敦第11战斗机联队", 120, 1),
                    ("interceptor", "米德兰兹第12截击机联队", 90, 1),
                    ("naval_bomber", "海峡反舰航空联队", 60, 1),
                ],
            },
            {
                "name_zh": "不列颠共和空军轰炸机司令部",
                "name_en": "Republican Bomber Command",
                "base_state": "uob_midlands",
                "commander_id": "kr_uob_harris",
                "wings": [
                    ("tactical_bomber", "第1战略战术轰炸机联队", 90, 1),
                    ("cas", "欧陆登陆近距支援联队", 70, 1),
                ],
            },
        ],
    },
    "RUS": {
        "model_offset": 1,
        "theatres": [
            {
                "name_zh": "全俄武装力量最高统帅部 (STAVKA)",
                "name_en": "Russian State STAVKA",
                "state_id": "rus_moscow",
                "commander_id": "kr_rus_wrangel",
                "armies": [
                    {
                        "name_zh": "莫斯科中央突击集团军群",
                        "name_en": "Central Moscow Shock Army Group",
                        "state_id": "rus_moscow",
                        "commander_id": "hoi3_10353",
                        "corps": [
                            {
                                "name_zh": "莫斯科近卫装甲军（波格丹诺夫集群）",
                                "name_en": "Moscow Guards Tank Corps",
                                "state_id": "rus_moscow",
                                "commander_id": "hoi3_9852",
                                "divisions": [
                                    ("第1科尔尼洛夫近卫装甲师", "1st Kornilov Shock Tank Division", "armor", "rus_moscow", 28, 1.0, False, None),
                                    ("第2莫斯科重装甲师", "2nd Moscow Tank Division", "armor", "rus_moscow", 24, 1.0, False, None),
                                    ("第3萨文科夫国民突击师", "3rd National Shock Division", "motorized", "rus_moscow", 24, 1.0, False, "hoi3_10363"),
                                    ("莫斯科第1近卫步兵师", "1st Moscow Guards Infantry Division", "infantry", "rus_moscow", 20, 1.0, False, None),
                                    ("莫斯科第4步兵师", "4th Moscow Infantry Division", "infantry", "rus_moscow", 16, 0.95, False, None),
                                    ("伏尔加第8炮兵步兵师", "8th Volga Infantry Division", "infantry", "rus_moscow", 16, 0.95, False, "hoi3_10367"),
                                    ("莫斯科第12预备步兵师", "12th Moscow Reserve Division", "infantry", "rus_moscow", 12, 0.85, True, None),
                                ],
                            },
                            {
                                "name_zh": "斯摩棱斯克西部突击军（马尔科夫集群）",
                                "name_en": "Smolensk Western Shock Corps",
                                "state_id": "rus_smolensk",
                                "commander_id": "kr_rus_markov",
                                "divisions": [
                                    ("马尔科夫精锐突击步兵师", "Markov Elite Infantry Division", "infantry", "rus_smolensk", 26, 1.0, False, None),
                                    ("德罗兹多夫斯基第1摩托化师", "Drozdovsky Motorised Division", "motorized", "rus_smolensk", 24, 1.0, False, None),
                                    ("斯摩棱斯克第5步兵师", "5th Smolensk Infantry Division", "infantry", "rus_smolensk", 18, 1.0, False, "hoi3_10315"),
                                    ("第6西部要塞步兵师", "6th Western Fortress Division", "infantry_fort", "rus_smolensk", 16, 0.95, False, None),
                                    ("第9白俄罗斯边境骑兵师", "9th Western Cavalry Division", "cavalry", "rus_smolensk", 18, 0.95, False, None),
                                    ("第14步兵师（维亚济马）", "14th Vyazma Infantry Division", "infantry", "rus_smolensk", 15, 0.95, False, None),
                                ],
                            },
                        ],
                    },
                    {
                        "name_zh": "彼得格勒西北方面军群",
                        "name_en": "Petrograd Northwestern Front",
                        "state_id": "rus_petrograd",
                        "commander_id": "kr_rus_shatilov",
                        "corps": [
                            {
                                "name_zh": "彼得格勒-卡累利阿军",
                                "name_en": "Petrograd-Karelia Corps",
                                "state_id": "rus_petrograd",
                                "commander_id": "hoi3_9961",
                                "divisions": [
                                    ("彼得格勒第3近卫装甲师", "3rd Petrograd Armoured Division", "armor", "rus_petrograd", 22, 1.0, False, None),
                                    ("谢苗诺夫斯基近卫步兵师", "Semyonovsky Guards Infantry Division", "infantry", "rus_petrograd", 22, 1.0, False, None),
                                    ("普列奥布拉任斯基步兵师", "Preobrazhensky Infantry Division", "infantry", "rus_petrograd", 20, 1.0, False, None),
                                    ("诺夫哥罗德第11步兵师", "11th Novgorod Infantry Division", "infantry", "rus_petrograd", 16, 0.95, False, None),
                                    ("普斯科夫第15要塞步兵师", "15th Pskov Fortress Division", "infantry_fort", "rus_petrograd", 16, 0.95, False, None),
                                    ("喀琅施塔得海防卫戍师", "Kronstadt Garrison Division", "garrison", "rus_petrograd", 15, 0.95, False, None),
                                ],
                            }
                        ],
                    },
                    {
                        "name_zh": "南俄顿河-察里津方面军群（邓尼金集团军群）",
                        "name_en": "Southern Don-Tsaritsyn Front",
                        "state_id": "rus_tsaritsyn",
                        "commander_id": "kr_rus_denikin",
                        "corps": [
                            {
                                "name_zh": "顿河哥萨克与伏尔加突击军",
                                "name_en": "Don Cossack & Volga Corps",
                                "state_id": "rus_tsaritsyn",
                                "commander_id": "hoi3_10336",
                                "divisions": [
                                    ("顿河第1近卫哥萨克骑兵师", "1st Don Cossack Cavalry Division", "cavalry", "rus_tsaritsyn", 24, 1.0, False, None),
                                    ("库班第2哥萨克摩托化师", "2nd Kuban Motorised Division", "motorized", "rus_tsaritsyn", 22, 1.0, False, None),
                                    ("察里津第62铁血步兵师", "62nd Tsaritsyn Infantry Division", "infantry", "rus_tsaritsyn", 22, 1.0, False, "hoi3_9881"),
                                    ("沃罗涅日第16步兵师", "16th Voronezh Infantry Division", "infantry", "rus_tsaritsyn", 16, 0.95, False, None),
                                    ("萨拉托夫第18步兵师", "18th Saratov Infantry Division", "infantry", "rus_tsaritsyn", 15, 0.95, False, None),
                                    ("南俄第19步兵师", "19th South Russian Infantry Division", "infantry", "rus_tsaritsyn", 15, 0.9, False, None),
                                    ("高加索第21山地步兵师", "21st Caucasus Mountain Division", "mountain", "rus_tsaritsyn", 18, 0.95, False, None),
                                ],
                            }
                        ],
                    },
                ],
            }
        ],
        "navy": [
            {
                "name_zh": "俄罗斯波罗的海与黑海舰队",
                "name_en": "Russian Baltic & Black Sea Fleets",
                "base_state": "rus_petrograd",
                "commander_id": "hoi3_10425",
                "ships": [
                    ("battleship", "甘古特级战列舰 · 彼得大帝号", "RFS Pyotr Veliky", 1),
                    ("battleship", "甘古特级战列舰 · 塞瓦斯托波尔号", "RFS Sevastopol", 1),
                    ("heavy_cruiser", "基洛夫级（改名科尔尼洛夫级）重巡 · 莫斯科号", "RFS Moskva", 2),
                    ("light_cruiser", "留里克号轻巡洋舰", "RFS Rurik", 1),
                    ("destroyer", "芬兰湾第1驱逐舰分队", "1st Baltic Destroyer Flotilla", 2),
                    ("destroyer", "芬兰湾第2驱逐舰分队", "2nd Baltic Destroyer Flotilla", 1),
                    ("submarine", "波罗的海第1潜艇分队", "1st Baltic Submarine Flotilla", 2),
                    ("submarine", "波罗的海第2潜艇分队", "2nd Baltic Submarine Flotilla", 1),
                ],
            }
        ],
        "air": [
            {
                "name_zh": "俄罗斯西部航空集团军",
                "name_en": "Western Russian Air Army",
                "base_state": "rus_moscow",
                "commander_id": "hoi3_10473",
                "wings": [
                    ("interceptor", "莫斯科第1战斗机航空团", 110, 1),
                    ("cas", "西部近距攻击机航空团", 80, 1),
                    ("tactical_bomber", "俄罗斯第1战术轰炸机团", 70, 1),
                ],
            }
        ],
    },
    "AUS": {
        "model_offset": 1,
        "theatres": [
            {
                "name_zh": "奥匈帝国皇家陆军最高司令部 (AOK Wien)",
                "name_en": "Armeeoberkommando Wien",
                "state_id": "aus_vienna",
                "commander_id": "kr_aus_eugen",
                "armies": [
                    {
                        "name_zh": "帝国第1集团军（奥地利-波希米亚工业核心）",
                        "name_en": "k.u.k. 1. Armee",
                        "state_id": "aus_vienna",
                        "commander_id": "kr_aus_boroevic",
                        "corps": [
                            {
                                "name_zh": "维也纳第1皇家机械化军",
                                "name_en": "I. k.u.k. Korps (Wien)",
                                "state_id": "aus_vienna",
                                "commander_id": "hoi3_568",
                                "divisions": [
                                    ("帝国第1维也纳快速装甲师", "1. k.u.k. Schnelle Panzer-Division", "armor", "aus_vienna", 24, 1.0, False, None),
                                    ("帝国第1德意志大师步兵师", "1. Hoch- und Deutschmeister Division", "infantry", "aus_vienna", 22, 1.0, False, None),
                                    ("蒂罗尔第2阿尔卑斯山地师", "2. Tiroler Gebirgs-Division", "mountain", "aus_vienna", 24, 1.0, False, "hoi3_227"),
                                    ("施蒂里亚第3山地步兵师", "3. Steirische Gebirgs-Division", "mountain", "aus_vienna", 18, 0.95, False, None),
                                    ("下奥地利第4步兵师", "4. Niederösterreichische Division", "infantry", "aus_vienna", 16, 0.95, False, None),
                                ],
                            },
                            {
                                "name_zh": "波希米亚王国自治军（布拉格-斯洛伐克）",
                                "name_en": "Böhmisches Korps (Prag)",
                                "state_id": "aus_bohemia",
                                "commander_id": "hoi3_18035",
                                "divisions": [
                                    ("波希米亚第1斯柯达装甲旅", "1. Böhmische Panzer-Division", "armor", "aus_bohemia", 22, 1.0, False, "hoi3_18005"),
                                    ("布拉格第8自治步兵师", "8. Böhmische Infanterie-Division", "infantry", "aus_bohemia", 18, 1.0, False, "hoi3_18015"),
                                    ("摩拉维亚第9要塞步兵师", "9. Mährische Festungs-Division", "infantry_fort", "aus_bohemia", 18, 0.95, False, None),
                                    ("苏台德第10步兵师", "10. Sudeten-Infanterie-Division", "infantry", "aus_bohemia", 16, 0.95, False, None),
                                    ("斯洛伐克第14喀尔巴阡步兵师", "14. Slowakische Infanterie-Division", "infantry", "aus_slovakia", 15, 0.9, False, None),
                                    ("普雷斯堡第15步兵师", "15. Pressburg Infanterie-Division", "infantry", "aus_slovakia", 14, 0.9, False, None),
                                ],
                            },
                        ],
                    },
                    {
                        "name_zh": "帝国第2集团军（匈牙利国防军与伊利里亚防务群）",
                        "name_en": "k.u.k. 2. Armee (Ungarn-Illyrien)",
                        "state_id": "aus_hungary",
                        "commander_id": None,
                        "corps": [
                            {
                                "name_zh": "匈牙利皇家国防军（Honvéd）",
                                "name_en": "Königlich Ungarische Honvéd-Korps",
                                "state_id": "aus_hungary",
                                "commander_id": None,
                                "divisions": [
                                    ("布达佩斯第1皇家摩托化骑兵师", "1. Honvéd Motorisierte Division", "motorized", "aus_hungary", 20, 1.0, False, None),
                                    ("匈牙利第11骠骑兵师", "11. Honvéd Husaren-Division", "cavalry", "aus_hungary", 18, 0.95, False, None),
                                    ("匈牙利第12步兵师（布达佩斯）", "12. Honvéd Infanterie-Division", "infantry", "aus_hungary", 16, 0.95, False, None),
                                    ("特兰西瓦尼亚第13守备步兵师", "13. Siebenbürgen Infanterie-Division", "infantry", "aus_hungary", 16, 0.95, False, None),
                                    ("德布勒森第16预备步兵师", "16. Debrecen Reserve-Division", "infantry", "aus_hungary", 12, 0.85, True, None),
                                ],
                            },
                            {
                                "name_zh": "伊利里亚与亚得里亚海防军",
                                "name_en": "Illyrisches Korps (Agram)",
                                "state_id": "aus_illyria",
                                "commander_id": None,
                                "divisions": [
                                    ("萨格勒布第17克罗地亚步兵师", "17. Kroatische Infanterie-Division", "infantry", "aus_illyria", 16, 0.95, False, None),
                                    ("波斯尼亚第18山地猎兵师", "18. Bosnisch-Herzegowinische Gebirgs-Division", "mountain", "aus_illyria", 20, 1.0, False, None),
                                    ("达尔马提亚第19海岸步兵师", "19. Dalmatinische Infanterie-Division", "infantry", "aus_illyria", 14, 0.9, False, None),
                                    ("阜姆-普拉军港卫戍师", "Pola-Fiume Festungs-Division", "garrison", "aus_illyria", 14, 0.9, False, None),
                                ],
                            },
                        ],
                    },
                ],
            }
        ],
        "navy": [
            {
                "name_zh": "奥匈帝国皇家海军主力 (k.u.k. Kriegsmarine)",
                "name_en": "k.u.k. Kriegsmarine",
                "base_state": "aus_illyria",
                "commander_id": "kr_aus_horthy",
                "ships": [
                    ("battleship", "联合力量级战列舰 · 联合力量号", "SMS Viribus Unitis", 2),
                    ("battleship", "联合力量级战列舰 · 特格霍夫号", "SMS Tegetthoff", 2),
                    ("heavy_cruiser", "圣格奥尔基号重巡洋舰", "SMS Sankt Georg", 1),
                    ("light_cruiser", "诺瓦拉号快速轻巡洋舰", "SMS Novara", 2),
                    ("destroyer", "亚得里亚海第1驱逐舰分队", "1. Adria Zerstörer-Flottille", 2),
                    ("submarine", "普拉港潜艇分队", "k.u.k. U-Boot-Flottille", 1),
                ],
            }
        ],
        "air": [
            {
                "name_zh": "奥匈帝国皇家空军第1航空军",
                "name_en": "k.u.k. Luftfahrtruppen",
                "base_state": "aus_vienna",
                "commander_id": "kr_aus_lohr",
                "wings": [
                    ("interceptor", "维也纳帝国战斗机联队", 80, 1),
                    ("cas", "波希米亚近距支援联队", 60, 1),
                ],
            }
        ],
    },
    "UKR": {
        "model_offset": 0,
        "theatres": [
            {
                "name_zh": "乌克兰国武装力量总司令部（基辅）",
                "name_en": "Ukrainian State High Command",
                "state_id": "ukr_kiev",
                "commander_id": "kr_ukr_omelianovych",
                "armies": [
                    {
                        "name_zh": "乌克兰东线盾牌集团军",
                        "name_en": "1st Ukrainian Field Army",
                        "state_id": "ukr_kharkov",
                        "commander_id": "hoi3_10333",
                        "corps": [
                            {
                                "name_zh": "基辅第1右岸军团",
                                "name_en": "1st Kyiv Corps",
                                "state_id": "ukr_kiev",
                                "commander_id": "hoi3_9873",
                                "divisions": [
                                    ("酋长近卫第1步兵师（基辅）", "1st Hetman Guard Infantry Division", "infantry", "ukr_kiev", 18, 1.0, False, None),
                                    ("基辅第2步兵师", "2nd Kyiv Infantry Division", "infantry", "ukr_kiev", 15, 0.95, False, None),
                                    ("基辅第3摩托化哥萨克师", "3rd Motorised Cossack Division", "motorized", "ukr_kiev", 18, 0.95, False, None),
                                    ("波多利亚第4步兵师", "4th Podolia Infantry Division", "infantry", "ukr_kiev", 14, 0.9, False, None),
                                    ("敖德萨第5海防步兵师", "5th Odessa Infantry Division", "infantry", "ukr_kiev", 14, 0.9, False, None),
                                    ("沃伦第6哥萨克骑兵师", "6th Volhynia Cavalry Division", "cavalry", "ukr_kiev", 16, 0.95, False, None),
                                ],
                            },
                            {
                                "name_zh": "扎波罗热-顿巴斯左岸军团（哈尔科夫）",
                                "name_en": "2nd Zaporozhian Corps",
                                "state_id": "ukr_kharkov",
                                "commander_id": "kr_ukr_bolbochan",
                                "divisions": [
                                    ("乌克兰第1近卫装甲师（哈尔科夫）", "1st Ukrainian Armoured Division", "armor", "ukr_kharkov", 20, 1.0, False, "hoi3_10257"),
                                    ("扎波罗热精锐第7步兵师", "7th Zaporozhian Infantry Division", "infantry", "ukr_kharkov", 18, 1.0, False, None),
                                    ("哈尔科夫第8重工步兵师", "8th Kharkov Infantry Division", "infantry", "ukr_kharkov", 16, 0.95, False, None),
                                    ("顿巴斯第9矿区步兵师", "9th Donbas Infantry Division", "infantry", "ukr_kharkov", 15, 0.95, False, None),
                                    ("波尔塔瓦第10步兵师", "10th Poltava Infantry Division", "infantry", "ukr_kharkov", 14, 0.9, False, None),
                                    ("克里米亚塞瓦斯托波尔守备师", "Crimea Garrison Division", "garrison", "ukr_kharkov", 14, 0.9, False, None),
                                ],
                            },
                        ],
                    }
                ],
            }
        ],
        "navy": [
            {
                "name_zh": "乌克兰黑海舰队",
                "name_en": "Ukrainian Black Sea Fleet",
                "base_state": "ukr_kharkov",
                "commander_id": "kr_ukr_shramchenko",
                "ships": [
                    ("light_cruiser", "赫尔松号轻巡洋舰", "UNS Kherson", 1),
                    ("destroyer", "塞瓦斯托波尔驱逐舰分队", "Black Sea Destroyer Flotilla", 1),
                    ("submarine", "敖德萨潜艇分队", "Odessa Submarine Flotilla", 1),
                ],
            }
        ],
        "air": [
            {
                "name_zh": "乌克兰航空团（基辅）",
                "name_en": "Ukrainian Air Wing",
                "base_state": "ukr_kiev",
                "commander_id": None,
                "wings": [("interceptor", "基辅第1战斗机大队", 60, 0)],
            }
        ],
    },
    "POL": {
        "model_offset": 0,
        "theatres": [
            {
                "name_zh": "波兰王国陆军总司令部（华沙）",
                "name_en": "Sztab Generalny Królestwa Polskiego",
                "state_id": "pol_warsaw",
                "commander_id": "hoi3_8123",
                "armies": [
                    {
                        "name_zh": "华沙中央野战集团军",
                        "name_en": "Armia Warszawa",
                        "state_id": "pol_warsaw",
                        "commander_id": "hoi3_8132",
                        "corps": [
                            {
                                "name_zh": "马佐夫舍第1军（华沙）",
                                "name_en": "I Korpus Mazowiecki",
                                "state_id": "pol_warsaw",
                                "commander_id": "hoi3_8075",
                                "divisions": [
                                    ("波兰第10摩托化装甲师", "10. Dywizja Zmechanizowana", "motorized", "pol_warsaw", 22, 1.0, False, None),
                                    ("华沙第1皇家步兵师", "1. Królewska Dywizja Piechoty", "infantry", "pol_warsaw", 18, 1.0, False, None),
                                    ("马佐夫舍第8步兵师", "8. Dywizja Piechoty", "infantry", "pol_warsaw", 16, 0.95, False, None),
                                    ("罗兹第10步兵师", "10. Dywizja Piechoty (Łódź)", "infantry", "pol_warsaw", 15, 0.95, False, None),
                                    ("华沙枪骑兵师", "Mazowiecka Dywizja Kawalerii", "cavalry", "pol_warsaw", 18, 0.95, False, None),
                                ],
                            },
                            {
                                "name_zh": "克拉科夫第2军（小波兰）",
                                "name_en": "II Korpus Krakowski",
                                "state_id": "pol_krakow",
                                "commander_id": "hoi3_8140",
                                "divisions": [
                                    ("克拉科夫第6步兵师", "6. Dywizja Piechoty", "infantry", "pol_krakow", 18, 1.0, False, None),
                                    ("小波兰第7步兵师", "7. Dywizja Piechoty", "infantry", "pol_krakow", 15, 0.95, False, None),
                                    ("塔特拉第21山地步兵师", "21. Dywizja Piechoty Górskiej", "mountain", "pol_krakow", 18, 0.95, False, None),
                                    ("卢布林第3步兵师", "3. Dywizja Piechoty", "infantry", "pol_krakow", 14, 0.9, False, None),
                                ],
                            },
                            {
                                "name_zh": "布列斯特-波德拉谢东部独立集群",
                                "name_en": "Samodzielna Grupa Operacyjna Polesie",
                                "state_id": "pol_east",
                                "commander_id": "hoi3_8057",
                                "divisions": [
                                    ("波德拉谢枪骑兵师", "Podlaska Dywizja Kawalerii", "cavalry", "pol_east", 20, 1.0, False, "hoi3_8002"),
                                    ("布列斯特第9步兵师", "9. Dywizja Piechoty (Brześć)", "infantry", "pol_east", 16, 0.95, False, None),
                                    ("波列西耶第30步兵师", "30. Dywizja Piechoty Poleska", "infantry", "pol_east", 15, 0.95, False, None),
                                ],
                            },
                        ],
                    }
                ],
            }
        ],
        "navy": [],
        "air": [
            {
                "name_zh": "波兰王国航空团",
                "name_en": "Lotnictwo Królestwa Polskiego",
                "base_state": "pol_warsaw",
                "commander_id": None,
                "wings": [("interceptor", "华沙第1追求者战斗机联队", 55, 0)],
            }
        ],
    },
    "SRI": {
        "model_offset": 1,
        "theatres": [
            {
                "name_zh": "意大利社共赤卫军总部（都灵）",
                "name_en": "Comando Supremo Guardia Rossa",
                "state_id": "sri_piedmont",
                "commander_id": "kr_sri_longo",
                "armies": [
                    {
                        "name_zh": "皮埃蒙特-利古里亚革命野战集团军",
                        "name_en": "1a Armata Rivoluzionaria",
                        "state_id": "sri_piedmont",
                        "commander_id": "kr_sri_pacciardi",
                        "corps": [
                            {
                                "name_zh": "都灵机械化与山地突击军",
                                "name_en": "Corpo d'Assalto di Torino",
                                "state_id": "sri_piedmont",
                                "commander_id": "hoi3_6243",
                                "divisions": [
                                    ("社共第1菲亚特赤卫装甲师", "1a Divisione Corazzata Rossa", "armor", "sri_piedmont", 22, 1.0, False, None),
                                    ("社共第2热那亚摩托化师", "2a Divisione Motorizzata Genova", "motorized", "sri_piedmont", 18, 0.95, False, None),
                                    ("加里波第第1阿尔卑斯山地师", "1a Divisione Alpina Garibaldi", "mountain", "sri_piedmont", 22, 1.0, False, None),
                                    ("皮埃蒙特第2山地步兵师", "2a Divisione Alpina Piemonte", "mountain", "sri_piedmont", 18, 0.95, False, None),
                                    ("都灵工人第3赤卫步兵师", "3a Divisione Fanteria Torino", "infantry", "sri_piedmont", 18, 1.0, False, None),
                                    ("博洛尼亚第4赤卫步兵师", "4a Divisione Emilia", "infantry", "sri_piedmont", 16, 0.95, False, None),
                                    ("佛罗伦萨第5步兵师", "5a Divisione Toscana", "infantry", "sri_piedmont", 15, 0.95, False, None),
                                    ("热那亚港口守备师", "Divisione Costiera Genova", "garrison", "sri_piedmont", 14, 0.9, False, None),
                                    ("皮埃蒙特人民工团民兵师", "Divisione Milizia USI", "militia", "sri_piedmont", 12, 0.85, True, None),
                                ],
                            }
                        ],
                    }
                ],
            }
        ],
        "navy": [
            {
                "name_zh": "意大利社共利古里亚人民舰队",
                "name_en": "Marina Popolare Ligure",
                "base_state": "sri_piedmont",
                "commander_id": "hoi3_6180",
                "ships": [
                    ("heavy_cruiser", "热那亚号重巡洋舰", "SRIS Genova", 1),
                    ("light_cruiser", "加里波第号轻巡洋舰", "SRIS Garibaldi", 2),
                    ("destroyer", "利古里亚第1驱逐舰分队", "1a Flottiglia Cacciatorpediniere", 2),
                    ("submarine", "热那亚人民潜艇分队", "1a Flottiglia Sommergibili", 2),
                ],
            }
        ],
        "air": [
            {
                "name_zh": "社共人民空军联队",
                "name_en": "Aviazione Popolare",
                "base_state": "sri_piedmont",
                "commander_id": "hoi3_6224",
                "wings": [
                    ("interceptor", "都灵第1截击机联队", 70, 1),
                    ("cas", "波河近距攻击联队", 50, 1),
                ],
            }
        ],
    },
    "ITA": {
        "model_offset": 0,
        "theatres": [
            {
                "name_zh": "意大利共和国最高司令部（罗马）",
                "name_en": "Comando Supremo della Repubblica Italiana",
                "state_id": "ita_lazio",
                "commander_id": "hoi3_6126",
                "armies": [
                    {
                        "name_zh": "共和国中意野战集团军",
                        "name_en": "1a Armata Repubblicana",
                        "state_id": "ita_lazio",
                        "commander_id": "hoi3_6084",
                        "corps": [
                            {
                                "name_zh": "拉齐奥-翁布里亚第1军",
                                "name_en": "I Corpo d'Armata Roma",
                                "state_id": "ita_lazio",
                                "commander_id": None,
                                "divisions": [
                                    ("罗马第1快速摩托化师", "1a Divisione Celere Roma", "motorized", "ita_lazio", 18, 1.0, False, None),
                                    ("威尼斯第2步兵师", "2a Divisione Venezia", "infantry", "ita_lazio", 16, 0.95, False, None),
                                    ("伦巴第第3步兵师", "3a Divisione Lombardia", "infantry", "ita_lazio", 16, 0.95, False, None),
                                    ("阿布鲁齐第4山地步兵师", "4a Divisione Appennini", "mountain", "ita_lazio", 15, 0.95, False, None),
                                    ("拉齐奥第5步兵师", "5a Divisione Lazio", "infantry", "ita_lazio", 14, 0.9, False, None),
                                    ("民族复兴志愿民兵师", "Divisione Volontari Nazionali", "militia", "ita_lazio", 14, 0.9, False, None),
                                    ("第勒尼安海岸守备师", "Divisione Costiera Tirrenica", "garrison", "ita_lazio", 12, 0.85, True, None),
                                ],
                            }
                        ],
                    }
                ],
            }
        ],
        "navy": [
            {
                "name_zh": "意大利共和国主力舰队",
                "name_en": "Marina della Repubblica Italiana",
                "base_state": "ita_lazio",
                "commander_id": "hoi3_6158",
                "ships": [
                    ("battleship", "卡武尔伯爵号战列舰", "RN Conte di Cavour", 1),
                    ("heavy_cruiser", "扎拉号重巡洋舰", "RN Zara", 2),
                    ("light_cruiser", "威尼斯号轻巡洋舰", "RN Venezia", 1),
                    ("destroyer", "第1共和国驱逐舰分队", "1a Squadriglia Cacciatorpediniere", 1),
                ],
            }
        ],
        "air": [
            {
                "name_zh": "巴尔博航空军（罗马）",
                "name_en": "Regia Aeronautica Repubblicana",
                "base_state": "ita_lazio",
                "commander_id": "hoi3_6194",
                "wings": [
                    ("interceptor", "罗马第1战斗机联队", 75, 1),
                    ("tactical_bomber", "中意战术轰炸联队", 50, 1),
                ],
            }
        ],
    },
    "SIC": {
        "model_offset": 0,
        "theatres": [
            {
                "name_zh": "两西西里王国陆军总司令部（那不勒斯）",
                "name_en": "Comando Reale delle Due Sicilie",
                "state_id": "sic_naples",
                "commander_id": "hoi3_6102",
                "armies": [
                    {
                        "name_zh": "两西西里王国野战军",
                        "name_en": "Armata Reale Borbonica",
                        "state_id": "sic_naples",
                        "commander_id": "hoi3_6088",
                        "corps": [
                            {
                                "name_zh": "那不勒斯本土军",
                                "name_en": "Corpo di Napoli",
                                "state_id": "sic_naples",
                                "commander_id": None,
                                "divisions": [
                                    ("波旁皇家第1近卫步兵师（那不勒斯）", "1a Divisione Reale di Napoli", "infantry", "sic_naples", 20, 1.0, False, None),
                                    ("普利亚第2快速步兵师", "2a Divisione Puglia", "motorized", "sic_naples", 18, 0.95, False, None),
                                    ("卡拉布里亚第3步兵师", "3a Divisione Calabria", "infantry", "sic_naples", 15, 0.95, False, None),
                                    ("萨姆尼乌姆第4山地步兵师", "4a Divisione Sannio", "mountain", "sic_naples", 16, 0.95, False, None),
                                ],
                            },
                            {
                                "name_zh": "西西里-撒丁海岛军",
                                "name_en": "Corpo di Sicilia e Sardegna",
                                "state_id": "sic_sicily",
                                "commander_id": None,
                                "divisions": [
                                    ("巴勒莫第5西西里步兵师", "5a Divisione Sicilia", "infantry", "sic_sicily", 16, 0.95, False, None),
                                    ("墨西拿海峡要塞守备师", "Divisione Costiera Messina", "garrison", "sic_sicily", 15, 0.95, False, None),
                                    ("撒丁第6步兵师", "6a Divisione Sardegna", "infantry", "sic_sicily", 14, 0.9, False, None),
                                ],
                            },
                        ],
                    }
                ],
            }
        ],
        "navy": [
            {
                "name_zh": "两西西里皇家海军（那不勒斯-塔兰托）",
                "name_en": "Real Marina delle Due Sicilie",
                "base_state": "sic_naples",
                "commander_id": "hoi3_6162",
                "ships": [
                    ("battleship", "费迪南多号战列舰", "RMS Re Ferdinando", 1),
                    ("heavy_cruiser", "那不勒斯号重巡洋舰", "RMS Napoli", 2),
                    ("light_cruiser", "巴勒莫号轻巡洋舰", "RMS Palermo", 2),
                    ("destroyer", "第勒尼安海驱逐舰分队", "1a Flottiglia Borbonica", 2),
                    ("submarine", "西西里海峡潜艇分队", "Flottiglia Sommergibili Sicilia", 1),
                ],
            }
        ],
        "air": [
            {
                "name_zh": "两西西里皇家航空大队",
                "name_en": "Reale Aviazione Siciliana",
                "base_state": "sic_naples",
                "commander_id": None,
                "wings": [("interceptor", "那不勒斯防空联队", 45, 0)],
            }
        ],
    },
    "OTT": {
        "model_offset": 0,
        "theatres": [
            {
                "name_zh": "奥斯曼帝国总参谋部（君士坦丁堡）",
                "name_en": "Osmanlı Erkân-ı Harbiye-i Umumiye",
                "state_id": "ott_anatolia",
                "commander_id": "kr_ott_kemal",
                "armies": [
                    {
                        "name_zh": "奥斯曼第1帝国集团军（海峡与安纳托利亚）",
                        "name_en": "1. Osmanlı Ordusu",
                        "state_id": "ott_anatolia",
                        "commander_id": "hoi3_61023",
                        "corps": [
                            {
                                "name_zh": "君士坦丁堡-色雷斯第1军",
                                "name_en": "I. Kolordu (Konstantiniyye)",
                                "state_id": "ott_anatolia",
                                "commander_id": "kr_ott_inonu",
                                "divisions": [
                                    ("帝国近卫第1步兵师（君士坦丁堡）", "1. Hassa Piyade Fırkası", "infantry", "ott_anatolia", 22, 1.0, False, None),
                                    ("加里波利第2要塞步兵师", "2. Gelibolu İstihkam Fırkası", "infantry_fort", "ott_anatolia", 22, 1.0, False, None),
                                    ("安卡拉第3步兵师", "3. Ankara Piyade Fırkası", "infantry", "ott_anatolia", 18, 1.0, False, None),
                                    ("伊兹密尔第4步兵师", "4. İzmir Piyade Fırkası", "infantry", "ott_anatolia", 16, 0.95, False, None),
                                    ("安纳托利亚第5山地步兵师", "5. Anadolu Dağ Fırkası", "mountain", "ott_anatolia", 20, 1.0, False, "hoi3_61013"),
                                    ("高加索第6山地步兵师", "6. Kafkas Dağ Fırkası", "mountain", "ott_anatolia", 18, 0.95, False, None),
                                    ("帝国第1骑兵师（科尼亚）", "1. Süvari Fırkası", "cavalry", "ott_anatolia", 18, 0.95, False, "hoi3_61022"),
                                    ("布尔萨第7步兵师", "7. Bursa Piyade Fırkası", "infantry", "ott_anatolia", 15, 0.95, False, None),
                                    ("黑海沿岸第8守备师", "8. Karadeniz Garnizon Fırkası", "garrison", "ott_anatolia", 14, 0.9, False, None),
                                    ("安纳托利亚预备第9步兵师", "9. İhtiyat Piyade Fırkası", "infantry", "ott_anatolia", 12, 0.85, True, None),
                                ],
                            }
                        ],
                    }
                ],
            }
        ],
        "navy": [
            {
                "name_zh": "奥斯曼帝国海峡舰队 (Donanma-yı Hümayun)",
                "name_en": "Ottoman Imperial Navy",
                "base_state": "ott_anatolia",
                "commander_id": "kr_ott_orbay_sea",
                "ships": [
                    ("battlecruiser", "帝国战巡 · 亚武兹号", "TCG Yavuz Sultan Selim", 2),
                    ("light_cruiser", "哈米迪耶号轻巡洋舰", "TCG Hamidiye", 1),
                    ("destroyer", "达达尼尔驱逐舰分队", "1. Muhrip Filotillası", 1),
                    ("submarine", "马尔马拉潜艇分队", "1. Denizaltı Filotillası", 1),
                ],
            }
        ],
        "air": [
            {
                "name_zh": "奥斯曼帝国航空队",
                "name_en": "Osmanlı Hava Kuvvetleri",
                "base_state": "ott_anatolia",
                "commander_id": None,
                "wings": [("interceptor", "君士坦丁堡第1航空团", 50, 0)],
            }
        ],
    },
    "SPR": {
        "model_offset": 0,
        "theatres": [
            {
                "name_zh": "西班牙王国总参谋部（马德里）",
                "name_en": "Estado Mayor del Reino de España",
                "state_id": "spr_madrid",
                "commander_id": "hoi3_3426",
                "armies": [
                    {
                        "name_zh": "西班牙本土军团",
                        "name_en": "Ejército Peninsular",
                        "state_id": "spr_madrid",
                        "commander_id": "hoi3_3443",
                        "corps": [
                            {
                                "name_zh": "卡斯蒂利亚-加泰罗尼亚-安达卢西亚三大军区",
                                "name_en": "Cuerpos de Ejército de España",
                                "state_id": "spr_madrid",
                                "commander_id": "hoi3_3065",
                                "divisions": [
                                    ("马德里第1有机步兵师", "1a División Orgánica (Madrid)", "infantry", "spr_madrid", 16, 0.95, False, None),
                                    ("卡斯蒂利亚第6步兵师（布尔戈斯）", "6a División Orgánica (Burgos)", "infantry", "spr_madrid", 16, 0.95, False, None),
                                    ("西班牙王国近卫骑兵师", "División de Caballería Real", "cavalry", "spr_madrid", 16, 0.95, False, None),
                                    ("阿斯图里亚斯第8山地师", "8a División de Montaña", "mountain", "spr_madrid", 15, 0.9, False, None),
                                    ("巴塞罗那第4有机步兵师", "4a División Orgánica (Barcelona)", "infantry", "spr_catalonia", 15, 0.9, False, None),
                                    ("瓦伦西亚第3步兵师", "3a División Orgánica (Valencia)", "infantry", "spr_catalonia", 14, 0.9, False, None),
                                    ("萨拉戈萨第5步兵师", "5a División Orgánica (Zaragoza)", "infantry", "spr_catalonia", 14, 0.9, False, None),
                                    ("西班牙非洲外籍军团（塞维利亚驻屯）", "Legión Española (Ejército de África)", "infantry", "spr_andalusia", 24, 1.0, False, "hoi3_3467"),
                                    ("塞维利亚第2有机步兵师", "2a División Orgánica (Sevilla)", "infantry", "spr_andalusia", 14, 0.9, False, None),
                                    ("加的斯海峡海防师", "División Costera de Cádiz", "garrison", "spr_andalusia", 12, 0.85, True, None),
                                ],
                            }
                        ],
                    }
                ],
            }
        ],
        "navy": [
            {
                "name_zh": "西班牙皇家海军（卡塔赫纳-费罗尔）",
                "name_en": "Armada Real Española",
                "base_state": "spr_andalusia",
                "commander_id": None,
                "ships": [
                    ("battleship", "西班牙级战列舰 · 阿方索十三世号", "ARE Alfonso XIII", 1),
                    ("heavy_cruiser", "加那利号重巡洋舰", "ARE Canarias", 2),
                    ("light_cruiser", "塞尔韦拉海军上将号轻巡洋舰", "ARE Almirante Cervera", 1),
                    ("destroyer", "直布罗陀驱逐舰分队", "1a Flotilla de Destructores", 1),
                ],
            }
        ],
        "air": [
            {
                "name_zh": "西班牙皇家空军",
                "name_en": "Aviación Militar Real",
                "base_state": "spr_madrid",
                "commander_id": "hoi3_3486",
                "wings": [("interceptor", "马德里第1战斗机大队", 45, 0)],
            }
        ],
    },
    "ROM": {
        "model_offset": 0,
        "theatres": [
            {
                "name_zh": "罗马尼亚王国总参谋部（布加勒斯特）",
                "name_en": "Marele Stat Major al României",
                "state_id": "rom_bucharest",
                "commander_id": "hoi3_4303",
                "armies": [
                    {
                        "name_zh": "罗马尼亚野战集团军",
                        "name_en": "Armata 1 & 3 Română",
                        "state_id": "rom_bucharest",
                        "commander_id": "hoi3_4330",
                        "corps": [
                            {
                                "name_zh": "瓦拉几亚-喀尔巴阡军（布加勒斯特-普洛耶什蒂）",
                                "name_en": "Corpul 1 & Corpul de Munte",
                                "state_id": "rom_bucharest",
                                "commander_id": "hoi3_4470",
                                "divisions": [
                                    ("皇家第1近卫步兵师（布加勒斯特）", "Divizia 1 Gardă", "infantry", "rom_bucharest", 18, 1.0, False, None),
                                    ("喀尔巴阡第1山地猎兵师", "Divizia 1 Vânători de Munte", "mountain", "rom_bucharest", 22, 1.0, False, None),
                                    ("普洛耶什蒂油田守备师", "Divizia 2 Infanterie Ploiești", "infantry", "rom_bucharest", 16, 0.95, False, None),
                                    ("奥尔特尼亚第3步兵师", "Divizia 3 Infanterie", "infantry", "rom_bucharest", 15, 0.95, False, None),
                                    ("多布罗加第9步兵师", "Divizia 9 Infanterie", "infantry", "rom_bucharest", 16, 0.95, False, None),
                                    ("皇家第1骑兵师", "Divizia 1 Cavalerie", "cavalry", "rom_bucharest", 16, 0.95, False, None),
                                ],
                            },
                            {
                                "name_zh": "摩尔达维亚第3军（雅西）",
                                "name_en": "Corpul 3 Moldova",
                                "state_id": "rom_moldavia",
                                "commander_id": "hoi3_4350",
                                "divisions": [
                                    ("摩尔达维亚第6步兵师", "Divizia 6 Infanterie", "infantry", "rom_moldavia", 18, 1.0, False, None),
                                    ("雅西第7步兵师", "Divizia 7 Infanterie (Iași)", "infantry", "rom_moldavia", 15, 0.95, False, None),
                                    ("比萨拉比亚第8骑兵步兵师", "Divizia 8 Infanterie", "infantry", "rom_moldavia", 14, 0.9, False, None),
                                    ("喀尔巴阡第2山地旅", "Brigada 2 Munte", "mountain", "rom_moldavia", 18, 0.95, False, None),
                                ],
                            },
                        ],
                    }
                ],
            }
        ],
        "navy": [
            {
                "name_zh": "罗马尼亚黑海分舰队（康斯坦察）",
                "name_en": "Marina Regală Română",
                "base_state": "rom_bucharest",
                "commander_id": None,
                "ships": [
                    ("destroyer", "费迪南德国王级驱逐舰分队", "Escadrila Distrugătoare Regele Ferdinand", 1),
                    ("submarine", "海豚号潜艇分队", "Submarinul Delfinul", 1),
                ],
            }
        ],
        "air": [
            {
                "name_zh": "罗马尼亚皇家空军大队",
                "name_en": "Aeronautica Regală Română",
                "base_state": "rom_bucharest",
                "commander_id": None,
                "wings": [("interceptor", "普洛耶什蒂油田防空联队", 45, 0)],
            }
        ],
    },
    "BUL": {
        "model_offset": 0,
        "theatres": [
            {
                "name_zh": "保加利亚沙皇国总司令部（索菲亚）",
                "name_en": "Glavno Komandvane Sofiya",
                "state_id": "bul_sofia",
                "commander_id": "kr_bul_zhekov",
                "armies": [
                    {
                        "name_zh": "保加利亚第1与第2野战集团军",
                        "name_en": "1va & 2ra Balgarska Armiya",
                        "state_id": "bul_sofia",
                        "commander_id": "kr_bul_lukov",
                        "corps": [
                            {
                                "name_zh": "索菲亚-色雷斯-马其顿防务军",
                                "name_en": "Balkanski Korpus",
                                "state_id": "bul_sofia",
                                "commander_id": None,
                                "divisions": [
                                    ("索菲亚第1近卫步兵师", "1va Sofiyska Pekhotna Diviziya", "infantry", "bul_sofia", 22, 1.0, False, None),
                                    ("色雷斯第2步兵师", "2ra Trakiyska Pekhotna Diviziya", "infantry", "bul_sofia", 18, 1.0, False, None),
                                    ("巴尔干第3山地步兵师", "3ta Balkanska Planinska Diviziya", "mountain", "bul_sofia", 22, 1.0, False, None),
                                    ("普列文第4步兵师", "4ta Preslavska Diviziya", "infantry", "bul_sofia", 16, 0.95, False, None),
                                    ("多瑙河第5步兵师", "5ta Dunavska Diviziya", "infantry", "bul_sofia", 16, 0.95, False, None),
                                    ("马其顿第7里拉山地师", "7ma Rilska Planinska Diviziya", "mountain", "bul_sofia", 20, 1.0, False, None),
                                    ("保加利亚皇家第1快速骑兵师", "1va Konna Diviziya", "cavalry", "bul_sofia", 18, 0.95, False, None),
                                    ("布尔加斯黑海守备师", "Chernomorska Garnizonna Diviziya", "garrison", "bul_sofia", 14, 0.9, False, None),
                                ],
                            }
                        ],
                    }
                ],
            }
        ],
        "navy": [
            {
                "name_zh": "保加利亚黑海-爱琴海鱼雷艇分队",
                "name_en": "Balgarski Voennomorski Flot",
                "base_state": "bul_sofia",
                "commander_id": None,
                "ships": [("destroyer", "瓦尔纳近海护卫分队", "Varna Coastal Flotilla", 0)],
            }
        ],
        "air": [
            {
                "name_zh": "保加利亚皇家空军大队",
                "name_en": "Vazhdushni na Negovo Velichestvo Voiski",
                "base_state": "bul_sofia",
                "commander_id": "kr_bul_boydev",
                "wings": [("cas", "索菲亚战术支援联队", 40, 0)],
            }
        ],
    },
    "SER": {
        "model_offset": 0,
        "theatres": [
            {
                "name_zh": "塞尔维亚王国总司令部（贝尔格莱德）",
                "name_en": "Vrhovna Komanda Beograd",
                "state_id": "ser_belgrade",
                "commander_id": "kr_ser_bojovic",
                "armies": [
                    {
                        "name_zh": "塞尔维亚第1野战集团军",
                        "name_en": "1. Srpska Armija",
                        "state_id": "ser_belgrade",
                        "commander_id": "kr_ser_mihailovic",
                        "corps": [
                            {
                                "name_zh": "莫拉瓦-舒马迪亚军",
                                "name_en": "Moravski Korpus",
                                "state_id": "ser_belgrade",
                                "commander_id": "hoi3_46014",
                                "divisions": [
                                    ("舒马迪亚第1近卫步兵师（贝尔格莱德）", "1. Šumadijska Divizija", "infantry", "ser_belgrade", 20, 1.0, False, None),
                                    ("莫拉瓦第2山地突击师", "2. Moravska Planinska Divizija", "mountain", "ser_belgrade", 22, 1.0, False, None),
                                    ("德里纳第3山地步兵师", "3. Drinska Planinska Divizija", "mountain", "ser_belgrade", 18, 0.95, False, None),
                                    ("多瑙河第4步兵师", "4. Dunavska Divizija", "infantry", "ser_belgrade", 16, 0.95, False, None),
                                    ("蒂莫克第5边境步兵师", "5. Timočka Divizija", "infantry", "ser_belgrade", 16, 0.95, False, None),
                                    ("塞尔维亚皇家骑兵旅", "Kraljevska Konjička Brigada", "cavalry", "ser_belgrade", 16, 0.95, False, None),
                                ],
                            }
                        ],
                    }
                ],
            }
        ],
        "navy": [],
        "air": [
            {
                "name_zh": "塞尔维亚皇家航空大队",
                "name_en": "Srpsko Kraljevsko Vazduhoplovstvo",
                "base_state": "ser_belgrade",
                "commander_id": "hoi3_46035",
                "wings": [("interceptor", "贝尔格莱德战斗机大队", 35, 0)],
            }
        ],
    },
    "GRE": {
        "model_offset": 0,
        "theatres": [
            {
                "name_zh": "希腊王国陆军总司令部（雅典）",
                "name_en": "Geniko Epiteleio Stratou",
                "state_id": "gre_athens",
                "commander_id": "kr_gre_papagos",
                "armies": [
                    {
                        "name_zh": "色萨利-马其顿野战军",
                        "name_en": "Stratia Makedonias",
                        "state_id": "gre_athens",
                        "commander_id": "kr_gre_metaxas",
                        "corps": [
                            {
                                "name_zh": "雅典与北方山地军",
                                "name_en": "A & B Soma Stratou",
                                "state_id": "gre_athens",
                                "commander_id": None,
                                "divisions": [
                                    ("第1色萨利山地师", "I Merarchia Oreini", "mountain", "gre_athens", 20, 1.0, False, None),
                                    ("第2雅典近卫步兵师", "II Merarchia Athinon", "infantry", "gre_athens", 18, 1.0, False, None),
                                    ("第3伯罗奔尼撒步兵师", "III Merarchia Peloponnisou", "infantry", "gre_athens", 16, 0.95, False, None),
                                    ("第8伊庇鲁斯山地师", "VIII Merarchia Ipeirou", "mountain", "gre_athens", 20, 1.0, False, None),
                                    ("第10马其顿要塞步兵师", "X Merarchia Makedonias", "infantry_fort", "gre_athens", 16, 0.95, False, None),
                                    ("克里特海岛守备师", "V Merarchia Kritis", "garrison", "gre_athens", 14, 0.9, False, None),
                                ],
                            }
                        ],
                    }
                ],
            }
        ],
        "navy": [
            {
                "name_zh": "希腊皇家爱琴海舰队",
                "name_en": "Vasilikon Naftikon",
                "base_state": "gre_athens",
                "commander_id": "kr_gre_sakellariou",
                "ships": [
                    ("heavy_cruiser", "格奥尔基奥斯·阿韦罗夫号装甲巡洋舰", "RHS Georgios Averof", 1),
                    ("destroyer", "爱琴海驱逐舰分队", "Aegean Destroyer Flotilla", 1),
                    ("submarine", "帕帕尼科利斯潜艇分队", "Greek Submarine Flotilla", 1),
                ],
            }
        ],
        "air": [
            {
                "name_zh": "希腊皇家空军大队",
                "name_en": "Elliniki Vasiliki Aeroporia",
                "base_state": "gre_athens",
                "commander_id": None,
                "wings": [("interceptor", "雅典防空大队", 30, 0)],
            }
        ],
    },
    "BEL": {
        "model_offset": 0,
        "theatres": [
            {
                "name_zh": "佛兰德-瓦隆总司令部（布鲁塞尔）",
                "name_en": "Armeeoberkommando Flandern-Wallonien",
                "state_id": "bel_flanders",
                "commander_id": "hoi3_68024",
                "armies": [
                    {
                        "name_zh": "默兹河-阿尔贝运河防务集团军",
                        "name_en": "Armée de la Meuse",
                        "state_id": "bel_flanders",
                        "commander_id": "hoi3_68030",
                        "corps": [
                            {
                                "name_zh": "布鲁塞尔-列日野战军",
                                "name_en": "Ier & IIe Corps Belges",
                                "state_id": "bel_flanders",
                                "commander_id": None,
                                "divisions": [
                                    ("阿登猎兵精锐山地步兵师", "1ère Division de Chasseurs Ardennais", "mountain", "bel_flanders", 22, 1.0, False, None),
                                    ("布鲁塞尔第1近卫步兵师", "1ère Division d'Infanterie", "infantry", "bel_flanders", 18, 1.0, False, None),
                                    ("列日第2要塞步兵师", "2ème Division de Liège", "infantry_fort", "bel_flanders", 18, 1.0, False, None),
                                    ("安特卫普第3步兵师", "3ème Division d'Anvers", "infantry", "bel_flanders", 15, 0.95, False, None),
                                    ("佛兰德第4步兵师", "4ème Division de Flandre", "infantry", "bel_flanders", 15, 0.9, False, None),
                                    ("瓦隆第1快速骑兵师", "1ère Division de Cavalerie", "cavalry", "bel_flanders", 16, 0.95, False, None),
                                ],
                            }
                        ],
                    }
                ],
            }
        ],
        "navy": [],
        "air": [
            {
                "name_zh": "佛兰德-瓦隆防空大队",
                "name_en": "Aéronautique Militaire",
                "base_state": "bel_flanders",
                "commander_id": "hoi3_68051",
                "wings": [("interceptor", "布鲁塞尔第1防空联队", 40, 0)],
            }
        ],
    },
    "HOL": {
        "model_offset": 0,
        "theatres": [
            {
                "name_zh": "荷兰王国总参谋部（阿姆斯特丹）",
                "name_en": "Koninklijke Landmacht HQ",
                "state_id": "hol_holland",
                "commander_id": "hoi3_7815",
                "armies": [
                    {
                        "name_zh": "荷兰水堡垒野战军",
                        "name_en": "Veldleger Nederland",
                        "state_id": "hol_holland",
                        "commander_id": "hoi3_7827",
                        "corps": [
                            {
                                "name_zh": "格雷伯防线与荷兰本土军",
                                "name_en": "I & II Legerkorps",
                                "state_id": "hol_holland",
                                "commander_id": None,
                                "divisions": [
                                    ("阿姆斯特丹第1近卫步兵师", "1e Divisie Amsterdam", "infantry", "hol_holland", 18, 1.0, False, None),
                                    ("格雷伯第2要塞步兵师", "2e Divisie Grebbelinie", "infantry_fort", "hol_holland", 18, 1.0, False, None),
                                    ("鹿特丹第3步兵师", "3e Divisie Rotterdam", "infantry", "hol_holland", 15, 0.95, False, None),
                                    ("布拉班特第4步兵师", "4e Divisie Brabant", "infantry", "hol_holland", 14, 0.9, False, None),
                                    ("荷兰轻装快速机动旅", "Lichte Divisie", "motorized", "hol_holland", 16, 0.95, False, None),
                                ],
                            }
                        ],
                    }
                ],
            }
        ],
        "navy": [
            {
                "name_zh": "荷兰皇家北海舰队（登海尔德）",
                "name_en": "Koninklijke Marine",
                "base_state": "hol_holland",
                "commander_id": "hoi3_7838",
                "ships": [
                    ("light_cruiser", "德·勒伊特号轻巡洋舰", "HNLMS De Ruyter", 2),
                    ("light_cruiser", "特罗姆普号轻巡洋舰", "HNLMS Tromp", 2),
                    ("destroyer", "北海皇家驱逐舰分队", "1e Torpedobootjager Flottielje", 2),
                    ("submarine", "登海尔德潜艇分队", "1e Onderzeeboot Flottielje", 2),
                ],
            }
        ],
        "air": [
            {
                "name_zh": "荷兰皇家陆军航空大队",
                "name_en": "Luchtvaartafdeling",
                "base_state": "hol_holland",
                "commander_id": None,
                "wings": [("interceptor", "阿姆斯特丹福克战斗机大队", 40, 1)],
            }
        ],
    },
    "FIN": {
        "model_offset": 0,
        "theatres": [
            {
                "name_zh": "芬兰王国国防军最高司令部（赫尔辛基）",
                "name_en": "Suomen Puolustusvoimat HQ",
                "state_id": "fin_helsinki",
                "commander_id": "hoi3_9750",
                "armies": [
                    {
                        "name_zh": "卡累利阿地峡防卫军",
                        "name_en": "Kannaksen Armeija",
                        "state_id": "fin_helsinki",
                        "commander_id": "hoi3_9710",
                        "corps": [
                            {
                                "name_zh": "卡累利阿第2与第3猎兵军",
                                "name_en": "II & III Armeijakunta",
                                "state_id": "fin_helsinki",
                                "commander_id": "hoi3_9739",
                                "divisions": [
                                    ("赫尔辛基第1皇家步兵师", "1. Divisioona (Helsinki)", "infantry", "fin_helsinki", 22, 1.0, False, None),
                                    ("卡累利阿第4要塞步兵师", "4. Divisioona (Karjala)", "infantry_fort", "fin_helsinki", 22, 1.0, False, None),
                                    ("第9寒带森林猎兵师", "9. Jääkäridivisioona", "mountain", "fin_helsinki", 26, 1.0, False, None),
                                    ("维堡第5步兵师", "5. Divisioona (Viipuri)", "infantry", "fin_helsinki", 18, 1.0, False, None),
                                    ("拉普兰第12极地滑雪猎兵师", "12. Lapin Jääkäridivisioona", "mountain", "fin_helsinki", 22, 1.0, False, None),
                                    ("芬兰骑兵旅（拉彭兰塔）", "Ratsuväkiprikaati", "cavalry", "fin_helsinki", 18, 0.95, False, None),
                                ],
                            }
                        ],
                    }
                ],
            }
        ],
        "navy": [
            {
                "name_zh": "芬兰王国岸防舰队",
                "name_en": "Suomen Merivoimat",
                "base_state": "fin_helsinki",
                "commander_id": None,
                "ships": [
                    ("heavy_cruiser", "维纳莫伊宁号岸防铁甲舰", "FNS Väinämöinen", 1),
                    ("submarine", "芬兰湾潜艇中队", "Sukellusvenelaivue", 1),
                ],
            }
        ],
        "air": [
            {
                "name_zh": "芬兰王国空军大队",
                "name_en": "Suomen Ilmavoimat",
                "base_state": "fin_helsinki",
                "commander_id": "hoi3_9777",
                "wings": [("interceptor", "卡累利阿截击机大队", 35, 0)],
            }
        ],
    },
    "BAT": {
        "model_offset": 0,
        "theatres": [
            {
                "name_zh": "波罗的海联合公国国防军总部（里加）",
                "name_en": "Baltische Landeswehr HQ",
                "state_id": "bat_riga",
                "commander_id": "kr_bat_goltz",
                "armies": [
                    {
                        "name_zh": "利沃尼亚-爱沙尼亚防卫军",
                        "name_en": "Baltisches Korps",
                        "state_id": "bat_riga",
                        "commander_id": "kr_bat_pistohlkors",
                        "corps": [
                            {
                                "name_zh": "里加-纳尔瓦防卫军",
                                "name_en": "Korps Riga-Narva",
                                "state_id": "bat_riga",
                                "commander_id": None,
                                "divisions": [
                                    ("波罗的海德意志近卫第1师（里加）", "1. Baltische Landeswehr-Division", "infantry", "bat_riga", 24, 1.0, False, None),
                                    ("纳尔瓦第2要塞步兵师（爱沙尼亚）", "2. Estnische Festungs-Division", "infantry_fort", "bat_riga", 18, 1.0, False, None),
                                    ("库尔兰第3机动步兵师", "3. Kurland-Division", "motorized", "bat_riga", 18, 0.95, False, None),
                                    ("利沃尼亚第4步兵师", "4. Livland Infanterie-Division", "infantry", "bat_riga", 16, 0.95, False, None),
                                    ("道加瓦骑士骑兵旅", "Baltische Kavallerie-Brigade", "cavalry", "bat_riga", 18, 0.95, False, None),
                                ],
                            }
                        ],
                    }
                ],
            }
        ],
        "navy": [
            {
                "name_zh": "波罗的海公国近海舰队（里加-塔林）",
                "name_en": "Baltische Küstenflotte",
                "base_state": "bat_riga",
                "commander_id": "kr_bat_salza",
                "ships": [
                    ("destroyer", "里加湾驱逐舰分队", "Riga Zerstörer-Flottille", 1),
                    ("submarine", "塔林潜艇中队", "Reval U-Boot-Flottille", 1),
                ],
            }
        ],
        "air": [
            {
                "name_zh": "公国航空中队",
                "name_en": "Baltische Fliegerabteilung",
                "base_state": "bat_riga",
                "commander_id": None,
                "wings": [("interceptor", "里加防空中队", 25, 0)],
            }
        ],
    },
    "WHR": {
        "model_offset": 0,
        "theatres": [
            {
                "name_zh": "白鲁塞尼亚王国总司令部（明斯克）",
                "name_en": "White Ruthenian High Command",
                "state_id": "whr_minsk",
                "commander_id": "kr_whr_bulak",
                "armies": [
                    {
                        "name_zh": "明斯克-第聂伯上游防务军",
                        "name_en": "1st White Ruthenian Army",
                        "state_id": "whr_minsk",
                        "commander_id": "kr_whr_kusal",
                        "corps": [
                            {
                                "name_zh": "明斯克步兵与森林骑兵军",
                                "name_en": "Minsk Defensive Corps",
                                "state_id": "whr_minsk",
                                "commander_id": None,
                                "divisions": [
                                    ("明斯克第1皇家近卫步兵师", "1st Minsk Guard Infantry Division", "infantry", "whr_minsk", 18, 1.0, False, None),
                                    ("维捷布斯克第2要塞步兵师", "2nd Vitebsk Fortress Division", "infantry_fort", "whr_minsk", 16, 0.95, False, None),
                                    ("戈梅利第3步兵师", "3rd Gomel Infantry Division", "infantry", "whr_minsk", 15, 0.95, False, None),
                                    ("巴拉霍维奇森林突击骑兵师", "Bulak-Balakhovich Cavalry Division", "cavalry", "whr_minsk", 22, 1.0, False, None),
                                    ("格罗德诺第4步兵师", "4th Grodno Infantry Division", "infantry", "whr_minsk", 14, 0.9, False, None),
                                    ("波列西耶预备民兵师", "Polesie Militia Division", "militia", "whr_minsk", 12, 0.85, True, None),
                                ],
                            }
                        ],
                    }
                ],
            }
        ],
        "navy": [],
        "air": [
            {
                "name_zh": "白鲁塞尼亚防空大队",
                "name_en": "White Ruthenian Air Squadron",
                "base_state": "whr_minsk",
                "commander_id": "kr_whr_ezavitau",
                "wings": [("interceptor", "明斯克航空中队", 25, 0)],
            }
        ],
    },
    "SWE": {
        "model_offset": 0,
        "theatres": [
            {
                "name_zh": "瑞典王国国防军总司令部（斯德哥尔摩）",
                "name_en": "Försvarsstaben Stockholm",
                "state_id": "swe_stockholm",
                "commander_id": "hoi3_9024",
                "armies": [
                    {
                        "name_zh": "瑞典本土野战军",
                        "name_en": "Svenska Fältarmén",
                        "state_id": "swe_stockholm",
                        "commander_id": "hoi3_9008",
                        "corps": [
                            {
                                "name_zh": "斯德哥尔摩-斯科讷-诺尔兰军",
                                "name_en": "I & II Armékåren",
                                "state_id": "swe_stockholm",
                                "commander_id": None,
                                "divisions": [
                                    ("斯德哥尔摩第1近卫步兵师", "I. Arméfördelningen", "infantry", "swe_stockholm", 18, 1.0, False, None),
                                    ("斯科讷第2步兵师（马尔默）", "II. Arméfördelningen (Skåne)", "infantry", "swe_stockholm", 16, 0.95, False, None),
                                    ("西约特兰第3步兵师（哥德堡）", "III. Arméfördelningen", "infantry", "swe_stockholm", 16, 0.95, False, None),
                                    ("诺尔兰第4北极铁矿山地师", "IV. Norrlands Bergsdivision", "mountain", "swe_stockholm", 20, 1.0, False, None),
                                    ("哥特兰岛守备步兵师", "Gotlands Garnisonsdivision", "garrison", "swe_stockholm", 15, 0.95, False, None),
                                ],
                            }
                        ],
                    }
                ],
            }
        ],
        "navy": [
            {
                "name_zh": "瑞典皇家波罗的海舰队",
                "name_en": "Kungliga Svenska Flottan",
                "base_state": "swe_stockholm",
                "commander_id": "hoi3_9035",
                "ships": [
                    ("heavy_cruiser", "瑞典级岸防战列舰 · 瑞典号", "HSwMS Sverige", 2),
                    ("heavy_cruiser", "古斯塔夫五世号岸防战列舰", "HSwMS Gustaf V", 2),
                    ("light_cruiser", "哥特兰号航空巡洋舰", "HSwMS Gotland", 2),
                    ("destroyer", "斯德哥尔摩驱逐舰分队", "1. Jagardivisionen", 2),
                    ("submarine", "波罗的海潜艇分队", "1. Ubåtsdivisionen", 1),
                ],
            }
        ],
        "air": [
            {
                "name_zh": "瑞典皇家空军联队",
                "name_en": "Svenska Flygvapnet",
                "base_state": "swe_stockholm",
                "commander_id": "hoi3_9037",
                "wings": [("interceptor", "斯德哥尔摩第1战斗机联队", 45, 1)],
            }
        ],
    },
    "SWI": {
        "model_offset": 0,
        "theatres": [
            {
                "name_zh": "瑞士联邦国防军总司令部（伯尔尼）",
                "name_en": "Schweizer Armee HQ",
                "state_id": "swi_alps",
                "commander_id": "kr_swi_guisan",
                "armies": [
                    {
                        "name_zh": "阿尔卑斯国家堡垒防卫军",
                        "name_en": "Alpenfestung Armee",
                        "state_id": "swi_alps",
                        "commander_id": "kr_swi_wille",
                        "corps": [
                            {
                                "name_zh": "瑞士第1-3山地军",
                                "name_en": "1.-3. Gebirgsarmeekorps",
                                "state_id": "swi_alps",
                                "commander_id": None,
                                "divisions": [
                                    ("第1日内瓦-汝拉山地师", "1ère Division de Montagne", "mountain", "swi_alps", 22, 1.0, False, None),
                                    ("第2伯尔尼要塞山地师", "2. Gebirgs-Division (Bern)", "mountain", "swi_alps", 22, 1.0, False, None),
                                    ("第3圣哥达国家堡垒师", "3. Gotthard Festungs-Division", "infantry_fort", "swi_alps", 24, 1.0, False, None),
                                    ("第4苏黎世步兵师", "4. Infanterie-Division (Zürich)", "infantry", "swi_alps", 18, 0.95, False, None),
                                    ("第5巴塞尔边境守备师", "5. Grenz-Division (Basel)", "infantry_fort", "swi_alps", 18, 0.95, False, None),
                                ],
                            }
                        ],
                    }
                ],
            }
        ],
        "navy": [],
        "air": [
            {
                "name_zh": "瑞士联邦中立防空联队",
                "name_en": "Schweizer Flugwaffe",
                "base_state": "swi_alps",
                "commander_id": "kr_swi_bandi",
                "wings": [("interceptor", "阿尔卑斯防空中队", 35, 1)],
            }
        ],
    },
    "POR": {
        "model_offset": 0,
        "theatres": [
            {
                "name_zh": "葡萄牙王国总司令部（里斯本）",
                "name_en": "Comando do Exército Português",
                "state_id": "por_lisbon",
                "commander_id": "kr_por_norton",
                "armies": [
                    {
                        "name_zh": "葡萄牙本土防务军",
                        "name_en": "Exército Metropolitano",
                        "state_id": "por_lisbon",
                        "commander_id": "kr_por_carmona",
                        "corps": [
                            {
                                "name_zh": "里斯本-波尔图军",
                                "name_en": "I Corpo de Exército",
                                "state_id": "por_lisbon",
                                "commander_id": None,
                                "divisions": [
                                    ("里斯本第1皇家步兵师", "1a Divisão de Infantaria (Lisboa)", "infantry", "por_lisbon", 16, 0.95, False, None),
                                    ("波尔图第2步兵师", "2a Divisão de Infantaria (Porto)", "infantry", "por_lisbon", 15, 0.95, False, None),
                                    ("科英布拉第3步兵师", "3a Divisão de Infantaria", "infantry", "por_lisbon", 14, 0.9, False, None),
                                    ("埃武拉骑兵旅", "Brigada de Cavalaria", "cavalry", "por_lisbon", 15, 0.9, False, None),
                                    ("亚速尔-里斯本海防师", "Divisão Costeira do Atlântico", "garrison", "por_lisbon", 14, 0.9, False, None),
                                ],
                            }
                        ],
                    }
                ],
            }
        ],
        "navy": [
            {
                "name_zh": "葡萄牙皇家大西洋舰队",
                "name_en": "Marinha Real Portuguesa",
                "base_state": "por_lisbon",
                "commander_id": "kr_por_meireles",
                "ships": [
                    ("light_cruiser", "瓦斯科·达·伽马号轻巡洋舰", "NRP Vasco da Gama", 1),
                    ("destroyer", "塔霍河驱逐舰分队", "Flotilha de Contratorpedeiros", 1),
                    ("submarine", "大西洋潜艇分队", "Esquadrilha de Submarinos", 1),
                ],
            }
        ],
        "air": [
            {
                "name_zh": "葡萄牙皇家航空中队",
                "name_en": "Aeronáutica Militar",
                "base_state": "por_lisbon",
                "commander_id": None,
                "wings": [("interceptor", "里斯本防空中队", 25, 0)],
            }
        ],
    },
    "IRE": {
        "model_offset": 0,
        "theatres": [
            {
                "name_zh": "爱尔兰共和国国防军总部（都柏林）",
                "name_en": "Irish Defence Forces HQ",
                "state_id": "ire_dublin",
                "commander_id": "kr_ire_collins",
                "armies": [
                    {
                        "name_zh": "全岛防卫野战军",
                        "name_en": "Irish Field Army",
                        "state_id": "ire_dublin",
                        "commander_id": "kr_ire_mulcahy",
                        "corps": [
                            {
                                "name_zh": "都柏林-贝尔法斯特军",
                                "name_en": "Eastern & Ulster Corps",
                                "state_id": "ire_dublin",
                                "commander_id": "kr_ire_mcneill",
                                "divisions": [
                                    ("都柏林第1共和近卫步兵师", "1st Republican Guards Division", "infantry", "ire_dublin", 18, 1.0, False, None),
                                    ("阿尔斯特第2步兵师（贝尔法斯特）", "2nd Ulster Infantry Division", "infantry", "ire_dublin", 16, 0.95, False, None),
                                    ("科克第3南部海防师", "3rd Southern Coastal Division", "infantry", "ire_dublin", 15, 0.95, False, None),
                                    ("爱尔兰海岸民兵师", "Irish Territorial Militia Division", "militia", "ire_dublin", 14, 0.9, True, None),
                                ],
                            }
                        ],
                    }
                ],
            }
        ],
        "navy": [
            {
                "name_zh": "爱尔兰海海岸巡逻队",
                "name_en": "Irish Coastal Patrol Flotilla",
                "base_state": "ire_dublin",
                "commander_id": None,
                "ships": [("destroyer", "都柏林海防驱逐舰中队", "Dublin Patrol Flotilla", 0)],
            }
        ],
        "air": [
            {
                "name_zh": "爱尔兰航空团",
                "name_en": "Irish Air Corps",
                "base_state": "ire_dublin",
                "commander_id": None,
                "wings": [("interceptor", "都柏林防空中队", 20, 0)],
            }
        ],
    },
    "DEN": {
        "model_offset": 0,
        "theatres": [
            {
                "name_zh": "丹麦王国陆军司令部（哥本哈根）",
                "name_en": "Hærens Overkommando",
                "state_id": "den_jutland",
                "commander_id": "kr_den_prior",
                "armies": [
                    {
                        "name_zh": "西兰-日德兰防卫军",
                        "name_en": "Danske Hær",
                        "state_id": "den_jutland",
                        "commander_id": "kr_den_with",
                        "corps": [
                            {
                                "name_zh": "哥本哈根与日德兰师团",
                                "name_en": "Sjællandske & Jyske Division",
                                "state_id": "den_jutland",
                                "commander_id": None,
                                "divisions": [
                                    ("西兰岛第1皇家近卫步兵师", "Sjællandske Division", "infantry", "den_jutland", 16, 0.95, False, None),
                                    ("日德兰第2步兵师", "Jyske Division", "infantry", "den_jutland", 15, 0.95, False, None),
                                    ("厄勒海峡海岸守备师", "Øresund Garnisonsdivision", "garrison", "den_jutland", 14, 0.9, False, None),
                                ],
                            }
                        ],
                    }
                ],
            }
        ],
        "navy": [
            {
                "name_zh": "丹麦皇家海峡舰队",
                "name_en": "Kongelige Danske Marine",
                "base_state": "den_jutland",
                "commander_id": "kr_den_rechnitzer",
                "ships": [
                    ("light_cruiser", "尼尔斯·尤尔号岸防巡洋舰", "HDMS Niels Juel", 1),
                    ("destroyer", "厄勒海峡鱼雷艇分队", "Øresund Torpedo Flotilla", 1),
                ],
            }
        ],
        "air": [],
    },
    "NOR": {
        "model_offset": 0,
        "theatres": [
            {
                "name_zh": "挪威王国总司令部（奥斯陆）",
                "name_en": "Hærens Overkommando Oslo",
                "state_id": "nor_oslo",
                "commander_id": "kr_nor_ruge",
                "armies": [
                    {
                        "name_zh": "挪威峡湾山地野战军",
                        "name_en": "Den Norske Hær",
                        "state_id": "nor_oslo",
                        "commander_id": "kr_nor_laake",
                        "corps": [
                            {
                                "name_zh": "奥斯陆-纳尔维克山地师团",
                                "name_en": "1. & 6. Divisjon",
                                "state_id": "nor_oslo",
                                "commander_id": None,
                                "divisions": [
                                    ("奥斯陆第1步兵师", "1. Divisjon (Oslo)", "infantry", "nor_oslo", 16, 0.95, False, None),
                                    ("卑尔根第4峡湾山地师", "4. Bergdivisjon (Bergen)", "mountain", "nor_oslo", 18, 1.0, False, None),
                                    ("北极圈第6纳尔维克山地师", "6. Divisjon (Narvik)", "mountain", "nor_oslo", 20, 1.0, False, None),
                                ],
                            }
                        ],
                    }
                ],
            }
        ],
        "navy": [
            {
                "name_zh": "挪威皇家峡湾舰队",
                "name_en": "Kongelige Norske Marine",
                "base_state": "nor_oslo",
                "commander_id": "kr_nor_diesen",
                "ships": [
                    ("heavy_cruiser", "挪威号岸防战列舰", "HNoMS Norge", 1),
                    ("destroyer", "奥斯陆峡湾驱逐舰分队", "1. Jagerdivisjon", 1),
                    ("submarine", "北海潜艇分队", "Undervannsbåtdivisjon", 1),
                ],
            }
        ],
        "air": [],
    },
}
