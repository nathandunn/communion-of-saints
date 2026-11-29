import re, sys, collections
from xml.sax.saxutils import escape

SET = "COS"
LONG = "Communion of Saints"

# name|cost|type|pt|rarity|text|related tokens (; separated)
CARDS = r"""
# ---------------- WHITE: martyrs and clergy ----------------
St. Peter, Keeper of the Keys|2WW|Legendary Creature — Human Apostle Cleric|3/4|M|Vigilance\nOther Clerics you control get +1/+1.\nBinding and Loosing — {1}{W}, {T}: Tap or untap target creature.
St. Michael the Archangel|3WW|Legendary Creature — Angel|5/5|M|Flying, first strike, vigilance\nWhen St. Michael the Archangel enters the battlefield, destroy target Demon or target black creature.
St. Stephen, Protomartyr|W|Legendary Creature — Human Cleric Martyr|1/1|R|When St. Stephen, Protomartyr dies, create a 4/4 white Angel creature token with flying named Angel of the Host.|Angel of the Host
St. Lawrence, Deacon of Rome|1W|Legendary Creature — Human Cleric Martyr|2/2|R|Protection from red\nWhen St. Lawrence, Deacon of Rome dies, you gain 3 life and draw a card.
St. Sebastian, Twice Martyred|2W|Legendary Creature — Human Soldier Martyr|2/2|R|First strike\nWhen St. Sebastian, Twice Martyred dies, if he had no martyr counters on him, return him to the battlefield with a martyr counter on him.
St. George, Dragonslayer|2WW|Legendary Creature — Human Knight Martyr|3/3|R|First strike\nWhenever St. George, Dragonslayer blocks or becomes blocked by a creature with power 4 or greater, he gets +3/+3 until end of turn.
St. Benedict of Nursia|2W|Legendary Creature — Human Monk|2/4|R|Ora et Labora — At the beginning of your upkeep, choose one —\n• You gain 2 life.\n• Target creature you control gets +1/+1 and gains vigilance until end of turn.
St. Nicholas of Myra|2W|Legendary Creature — Human Cleric|2/3|R|Secret Alms — {2}, {T}: Create an Alms token. (It's an artifact with "{T}, Sacrifice this artifact: Add one mana of any color.")|Alms
St. Maximilian Kolbe|1W|Legendary Creature — Human Monk Martyr|1/2|R|Sacrifice St. Maximilian Kolbe: Another target creature you control gains indestructible until end of turn. You gain 2 life.
St. Agnes of Rome|1W|Legendary Creature — Human Martyr|1/3|U|Lifelink\nWhen St. Agnes of Rome dies, create a 1/1 white Sheep creature token named Lamb.|Lamb
St. Cecilia, Patroness of Music|1W|Legendary Creature — Human Martyr|1/2|U|Whenever you cast an instant or enchantment spell, you gain 1 life.
St. Martin of Tours|1W|Legendary Creature — Human Soldier Cleric|2/1|U|Split the Cloak — {T}: Prevent the next 2 damage that would be dealt to target creature this turn.
Swiss Guard|1W|Creature — Human Soldier|2/2|C|Vigilance
Parish Priest|1W|Creature — Human Cleric|1/2|C|When Parish Priest enters the battlefield, you gain 2 life.
Altar Server|W|Creature — Human|1/1|C|{T}: Target Cleric you control gets +1/+1 until end of turn.
Custodian Angel|2W|Creature — Angel|2/2|C|Flash\nFlying\nWhen Custodian Angel enters the battlefield, prevent all damage that would be dealt to target creature this turn.
Choir of Seraphim|4WW|Creature — Angel|4/6|U|Flying, vigilance\nOther Angels you control get +1/+1.
Canonization|3WW|Sorcery||R|Return target creature card from your graveyard to the battlefield with a halo counter on it. It has lifelink for as long as it has a halo counter on it.
Seed of the Church|1W|Instant||R|As an additional cost to cast this spell, sacrifice a creature.\nCreate X 1/1 white Human Pilgrim creature tokens, where X is the sacrificed creature's toughness.|Pilgrim
Sacrament of the Eucharist|3W|Enchantment — Sacrament||R|At the beginning of your upkeep, you gain 1 life for each creature you control.
Sacrament of Baptism|W|Enchantment — Aura Sacrament||C|Enchant creature\nEnchanted creature gets +1/+1, is white, and has protection from Demons.
Anointing of the Sick|W|Instant — Sacrament||C|Prevent all damage that would be dealt to target creature this turn. You gain 2 life.
Excommunication|1W|Enchantment — Aura||C|Enchant creature\nEnchanted creature can't attack or block, and its activated abilities can't be activated.

# ---------------- BLUE: Doctors of the Church ----------------
St. Augustine of Hippo|2UU|Legendary Creature — Human Cleric Doctor|2/4|M|Confessions — At the beginning of your upkeep, scry 2.\n{2}{U}, {T}: Draw a card.
St. Thomas Aquinas, Angelic Doctor|3UU|Legendary Creature — Human Monk Doctor|3/5|M|Summa — Whenever you cast your first spell each turn, draw a card.\nObjection and Reply — {2}{U}, {T}: Counter target spell unless its controller pays {2}.
St. Jerome, Translator|1U|Legendary Creature — Human Hermit Doctor|1/3|R|Vulgate — {T}: Draw a card, then discard a card.
St. Ambrose of Milan|2U|Legendary Creature — Human Cleric Doctor|2/3|R|Honey-Tongued — Spells your opponents cast that target creatures you control cost {1} more to cast.
St. Teresa of Ávila|2U|Legendary Creature — Human Nun Doctor|1/4|R|Interior Castle — {1}{U}, {T}: Put a mansion counter on St. Teresa of Ávila. Then if she has seven or more mansion counters on her, remove them all and draw seven cards.
St. Anthony of Padua|1U|Legendary Creature — Human Monk Doctor|1/2|R|Finder of Lost Things — When St. Anthony of Padua enters the battlefield, return target artifact or enchantment card from your graveyard to your hand.
St. Thérèse of Lisieux|U|Legendary Creature — Human Nun Doctor|0/1|R|The Little Way — Whenever you cast a spell with mana value 1, put a +1/+1 counter on St. Thérèse of Lisieux.\nShower of Roses — When she dies, draw two cards.
St. Catherine of Siena|1U|Legendary Creature — Human Nun Doctor|2/1|U|When St. Catherine of Siena enters the battlefield, return target creature to its owner's hand.
St. Albert the Great|2U|Legendary Creature — Human Cleric Doctor|2/2|U|Artifact spells you cast cost {1} less to cast.
St. Anselm of Canterbury|1U|Legendary Creature — Human Cleric Doctor|1/2|U|When St. Anselm of Canterbury enters the battlefield, scry 2.
St. Bonaventure, Seraphic Doctor|2U|Legendary Creature — Human Monk Doctor|2/2|U|Flying\nWhenever St. Bonaventure, Seraphic Doctor deals combat damage to a player, draw a card.
St. Francis de Sales|2U|Legendary Creature — Human Cleric Doctor|2/2|U|Gentle Persuasion — {U}, {T}: Target creature gets -2/-0 until end of turn.
St. Bede the Venerable|2U|Legendary Creature — Human Monk Doctor|2/2|C|When St. Bede the Venerable enters the battlefield, look at the top three cards of your library. Put one back and the rest on the bottom in any order.
Scriptorium Monk|1U|Creature — Human Monk|1/1|C|{1}{U}, {T}: Draw a card, then discard a card.
Seminarian|U|Creature — Human|1/1|C|When Seminarian enters the battlefield, scry 1.
Ecumenical Council|3UU|Sorcery||R|Draw two cards, then draw a card for each legendary creature you control.
Nicene Creed|1U|Enchantment||R|As Nicene Creed enters the battlefield, choose a card name.\nSpells with the chosen name can't be cast.
Anathema Sit|UU|Instant||C|Counter target spell.
Dogmatic Definition|2U|Instant||U|Counter target noncreature spell. Draw a card.
Lectio Divina|U|Sorcery||C|Scry 2, then draw a card.
Exile to Patmos|1U|Instant||C|Return target nonland permanent to its owner's hand.
Transubstantiation|1U|Instant||U|Until end of turn, target creature has base power and toughness 5/5. (The substance changes; the appearances remain.)

# ---------------- BLACK: penitents and the Last Things ----------------
St. Dismas, the Good Thief|B|Legendary Creature — Human Rogue|1/1|R|This Day in Paradise — When St. Dismas, the Good Thief dies, exile him. You gain 3 life and draw a card.
St. Longinus, Centurion of the Lance|2B|Legendary Creature — Human Soldier|3/2|R|Deathtouch\nWhenever St. Longinus, Centurion of the Lance deals combat damage to a player, you gain 2 life.
St. Matthew, the Tax Collector|1B|Legendary Creature — Human Apostle|2/1|R|When St. Matthew, the Tax Collector enters the battlefield, each opponent loses 1 life and you create an Alms token.\nLeave the Counting Table — {T}, Sacrifice an Alms: Draw a card.|Alms
St. Mary of Egypt|1B|Legendary Creature — Human Hermit|1/3|U|Penance — At the beginning of your upkeep, you may pay 1 life. If you do, put a +1/+1 counter on St. Mary of Egypt.
St. Camillus de Lellis|2B|Legendary Creature — Human Cleric|2/3|U|Lifelink\nWhenever another creature you control dies, you gain 1 life.
St. Margaret of Cortona|2B|Legendary Creature — Human|2/2|C|When St. Margaret of Cortona enters the battlefield, return target creature card with mana value 2 or less from your graveyard to your hand.
Angel of the Passover|3BB|Creature — Angel|4/4|R|Flying, deathtouch\nWhen Angel of the Passover enters the battlefield, destroy target creature that isn't enchanted.
Catacomb Fossor|3B|Creature — Human|2/2|C|When Catacomb Fossor enters the battlefield, return target creature card from your graveyard to your hand.
Poor Soul|1B|Creature — Spirit|2/1|C|Flying\nPoor Soul can't block.\n{3}{W}, Exile Poor Soul: You gain 4 life.
Penitent Pilgrim|B|Creature — Human Pilgrim|1/1|C|When Penitent Pilgrim dies, you gain 2 life.
Flagellant|1B|Creature — Human|3/1|C|At the beginning of your upkeep, you lose 1 life.
The Tempter|2B|Legendary Creature — Demon|3/3|U|Whenever The Tempter deals combat damage to a player, that player discards a card.
Legion|4BB|Legendary Creature — Demon|6/6|R|Flying, trample\nAt the beginning of your upkeep, sacrifice another creature. If you can't, Legion deals 6 damage to you.
Memento Mori|B|Instant||C|Target creature gets -2/-2 until end of turn.
Hour of Death|1BB|Instant — Last Thing||U|Destroy target creature.
Particular Judgment|2B|Sorcery — Last Thing||U|Target opponent sacrifices a creature. You gain life equal to that creature's toughness.
Gehenna|3BB|Enchantment — Last Thing||R|Creature cards in graveyards can't leave the graveyard.\nWhenever a creature dies, its controller loses 1 life.
Fires of Purgatory|1B|Enchantment||R|If a nontoken creature you control would die, exile it instead.\n{3}, Pay 2 life: Return a creature card exiled with Fires of Purgatory to the battlefield. Activate only as a sorcery.
Sacrament of Reconciliation|B|Instant — Sacrament||U|Discard any number of cards, then draw that many cards. You gain 1 life for each card discarded this way.
Ash Wednesday|2B|Sorcery||U|Each player sacrifices a creature. (Remember that you are dust.)
Dies Irae|3BB|Sorcery||R|Destroy all creatures.
Requiem Mass|2B|Sorcery||C|Return up to two target creature cards from your graveyard to your hand.

# ---------------- RED: the zealous and the missionaries ----------------
Elijah, Prophet of Fire|2RR|Legendary Creature — Human Prophet|3/3|M|Fire from Heaven — {R}{R}, {T}: Elijah, Prophet of Fire deals 3 damage to target creature.\nChariot of Fire — If Elijah would die, return him to his owner's hand instead.
St. John the Baptist|1R|Legendary Creature — Human Prophet Martyr|2/1|R|Haste\nPrepare the Way — Legendary creature spells you cast cost {1} less to cast.
St. Francis Xavier|2R|Legendary Creature — Human Cleric|2/2|R|Haste\nWhenever St. Francis Xavier attacks, create a 1/1 white Human Pilgrim creature token.|Pilgrim
St. Patrick, Apostle of Ireland|2R|Legendary Creature — Human Cleric|2/3|R|When St. Patrick, Apostle of Ireland enters the battlefield, destroy all Snakes. Then he deals 1 damage to each creature your opponents control.
St. James the Greater|2R|Legendary Creature — Human Apostle Martyr|3/2|R|First strike\nSon of Thunder — Pilgrims you control get +1/+0 and have haste.
Judas Maccabeus, the Hammer|2RR|Legendary Creature — Human Warrior|4/3|R|Haste\nWhenever Judas Maccabeus, the Hammer attacks, other attacking creatures get +1/+0 until end of turn.
Seraph of the Burning Coal|3RR|Creature — Angel|4/4|R|Flying\nWhen Seraph of the Burning Coal enters the battlefield, it deals 3 damage to any target.
St. Boniface, Apostle of the Germans|2R|Legendary Creature — Human Cleric Martyr|3/2|U|Fell the Oak — When St. Boniface, Apostle of the Germans enters the battlefield, destroy target artifact.
St. Catherine of Alexandria|1R|Legendary Creature — Human Martyr|2/2|U|Breaking Wheel — Whenever St. Catherine of Alexandria becomes the target of a spell or ability an opponent controls, she deals 2 damage to that player.
St. Barbara, Patroness of Artillery|2R|Legendary Creature — Human Martyr|2/2|U|{2}{R}, {T}: St. Barbara, Patroness of Artillery deals 2 damage to any target.
St. Philip Neri|1R|Legendary Creature — Human Cleric|2/1|C|Holy Mirth — Whenever St. Philip Neri attacks, target creature can't block this turn.
Jesuit Missionary|1R|Creature — Human Cleric|2/1|C|Haste
Zealous Preacher|R|Creature — Human Cleric|1/1|C|{R}: Zealous Preacher gets +1/+0 until end of turn.
Knight of Malta|2R|Creature — Human Knight|3/2|C|Menace
Pentecost|2RR|Sorcery||R|Until end of turn, creatures you control get +2/+1 and gain haste. Draw a card for each Apostle you control.
Tongues of Fire|R|Instant||C|Tongues of Fire deals 2 damage to any target.
Fire from Heaven|3R|Sorcery||U|Fire from Heaven deals 4 damage to target creature and 2 damage to that creature's controller.
Cleansing of the Temple|1R|Instant||U|Destroy target artifact and all Alms tokens.
Road to Damascus|1R|Instant||U|Gain control of target creature until end of turn. Untap it. Until end of turn, it gains haste and is white.
Burning Bush|1R|Enchantment||U|At the beginning of your upkeep, Burning Bush deals 1 damage to any target. (It burns and is not consumed.)
Sacrament of Confirmation|1R|Enchantment — Aura Sacrament||C|Enchant creature\nEnchanted creature gets +2/+1 and has haste.
Missionary Journey|1R|Sorcery||C|Discard a card, then draw two cards.

# ---------------- GREEN: hermits and Franciscans ----------------
St. Francis of Assisi|1GG|Legendary Creature — Human Monk|2/3|M|When St. Francis of Assisi enters the battlefield, create a 2/2 green Wolf creature token named Brother Wolf and a 1/1 green Bird creature token with flying named Songbird.\nCanticle — Non-Human creatures you control get +1/+1.|Brother Wolf;Songbird
St. Anthony the Great|2G|Legendary Creature — Human Hermit|2/4|R|Hexproof\nSolitude — At the beginning of your upkeep, if you control no other creatures, put a +1/+1 counter on St. Anthony the Great.
St. Clare of Assisi|1G|Legendary Creature — Human Nun|1/3|R|Creatures attacking you get -1/-0.
St. Isidore the Farmer|1G|Legendary Creature — Human Peasant|1/2|R|You may play an additional land on each of your turns.\nAngels you control have "{T}: Add {G}."
St. Kateri Tekakwitha|1G|Legendary Creature — Human|2/2|R|Whenever a land enters the battlefield under your control, put a +1/+1 counter on St. Kateri Tekakwitha.
St. Christopher, Bearer of Christ|3G|Legendary Creature — Giant Martyr|4/4|R|Ferry — {T}: Target creature with power 2 or less can't be blocked this turn.
St. Brigid of Kildare|1G|Legendary Creature — Human Nun|1/2|R|{2}, {T}: Create a Blessed Bread token. (It's an artifact with "{2}, {T}, Sacrifice this artifact: You gain 3 life.")|Blessed Bread
St. Hubert, Patron of Hunters|3G|Legendary Creature — Human Cleric|3/2|U|When St. Hubert, Patron of Hunters enters the battlefield, create a 3/3 green Elk creature token named Stag of the Vision.|Stag of the Vision
St. Kevin of Glendalough|1G|Legendary Creature — Human Hermit|1/2|U|{T}: Add {G}.
St. Rose of Lima|1G|Legendary Creature — Human|1/1|U|When St. Rose of Lima enters the battlefield, search your library for a basic land card, reveal it, put it into your hand, then shuffle.
St. Simeon Stylites|1G|Legendary Creature — Human Hermit|0/5|U|Defender, reach, hexproof
Wolf of Gubbio|2G|Legendary Creature — Wolf|4/2|U|Trample\nAs long as you control a Monk, Wolf of Gubbio gets +0/+2 and has vigilance.
St. Fiacre, Patron of Gardeners|G|Legendary Creature — Human Hermit|0/2|C|{T}: Add {G}.
St. Paul the First Hermit|2G|Legendary Creature — Human Hermit|1/4|C|Raven's Bread — At the beginning of your upkeep, you gain 1 life.
St. Roch|1G|Legendary Creature — Human Pilgrim|2/1|C|When St. Roch enters the battlefield, create a 1/1 green Dog creature token named Faithful Dog.|Faithful Dog
Franciscan Friar|1G|Creature — Human Monk|2/2|C|When Franciscan Friar dies, put a +1/+1 counter on target creature you control.
Desert Hermit|G|Creature — Human Hermit|1/1|C|Solitude — Desert Hermit gets +2/+2 as long as you control no other creatures.
Lion of St. Jerome|3G|Creature — Cat|4/3|C|Trample
Canticle of the Sun|2G|Enchantment||R|Lands you control have "{T}: Add one mana of any color."\nCreatures you control get +0/+1.
Loaves and Fishes|3GG|Sorcery||R|For each token you control, create a token that's a copy of it.
Forty Days in the Desert|2G|Sorcery||U|Search your library for up to two basic land cards. Put one onto the battlefield tapped and the other into your hand, then shuffle.
Sermon to the Birds|1G|Sorcery||C|Create two 1/1 green Bird creature tokens with flying named Songbird.|Songbird
Manna from Heaven|G|Instant||C|Create two Blessed Bread tokens.|Blessed Bread

# ---------------- MULTICOLOUR ----------------
Mary, Queen of All Saints|2WU|Legendary Creature — Human|3/5|M|Protection from black\nOther legendary creatures you control get +1/+1.\nIntercession — {T}: Prevent all damage that would be dealt to target creature this turn.
St. Joseph, Terror of Demons|1GW|Legendary Creature — Human Artificer|3/3|M|Vigilance\nDemons can't attack you.\nGuardian — {T}: Another target legendary creature you control gains hexproof and indestructible until end of turn.
St. Paul, Apostle to the Gentiles|1RW|Legendary Creature — Human Apostle Martyr|3/2|M|Epistles — Whenever you cast a noncreature spell, create a 1/1 white Human Pilgrim creature token.|Pilgrim
St. John the Evangelist|1WU|Legendary Creature — Human Apostle|2/3|R|Flying\nRevelation — At the beginning of your upkeep, look at the top card of your library. You may put it on the bottom.
St. Gabriel, Herald of the Annunciation|2WU|Legendary Creature — Angel|3/3|R|Flash\nFlying\nWhen St. Gabriel, Herald of the Annunciation enters the battlefield, search your library for a legendary creature card, reveal it, put it into your hand, then shuffle.
St. Raphael, Healer and Guide|2GW|Legendary Creature — Angel|3/4|R|Flying\nWhen St. Raphael, Healer and Guide enters the battlefield, you gain 4 life.\n{T}: Untap another target creature.
St. Mary Magdalene|1WB|Legendary Creature — Human|2/2|R|Lifelink\nWitness — Whenever a creature enters the battlefield from a graveyard, draw a card.
St. John of the Cross|1UB|Legendary Creature — Human Monk Doctor|1/4|R|Dark Night of the Soul — At the beginning of your upkeep, if you have no cards in hand, draw two cards.
St. Ignatius of Loyola|1UR|Legendary Creature — Human Soldier Cleric|3/2|R|Spiritual Exercises — Whenever you cast an instant or sorcery spell, scry 1.\nOther Clerics you control have haste.
St. Joan of Arc|1RW|Legendary Creature — Human Knight Martyr|3/2|R|First strike, haste\nWhenever St. Joan of Arc attacks, other attacking creatures get +1/+0 until end of turn.
St. Hildegard of Bingen|1GU|Legendary Creature — Human Nun Doctor|1/3|R|Viriditas — {T}: Add {G} or {U}.\nWhenever you cast an enchantment spell, draw a card.
St. Gregory the Great|2WU|Legendary Creature — Human Cleric Doctor|2/4|R|Other Clerics and Monks you control get +1/+1.\n{W}{U}, {T}: Draw a card.
St. Dominic, Hound of the Lord|1RW|Legendary Creature — Human Monk|2/3|R|Whenever you cast an instant or sorcery spell, St. Dominic, Hound of the Lord deals 1 damage to target opponent or Demon.
St. Padre Pio|2WB|Legendary Creature — Human Monk|2/4|R|Stigmata — Whenever St. Padre Pio is dealt damage, you gain that much life.\nBilocation — St. Padre Pio can block an additional creature each combat.
St. Martin de Porres|GW|Legendary Creature — Human Monk|1/2|U|{T}: You gain 1 life.\nNon-Human creature tokens you control have lifelink.
Sacrament of Holy Orders|WU|Enchantment — Aura Sacrament||U|Enchant creature\nEnchanted creature gets +1/+2, is a Cleric in addition to its other types, and has "{T}: You gain 1 life."
Sacrament of Matrimony|GW|Enchantment — Sacrament||U|As Sacrament of Matrimony enters the battlefield, choose two creatures you control.\nAs long as both chosen creatures are on the battlefield, each gets +1/+1 and has lifelink.

# ---------------- ARTIFACTS ----------------
Ark of the Covenant|5|Legendary Artifact||M|Legendary creatures you control get +1/+1.\nWhenever a creature an opponent controls deals combat damage to you, destroy that creature.
Keys of the Kingdom|3|Legendary Artifact||R|{2}, {T}: Choose one —\n• Target creature can't block this turn.\n• Untap target creature.
Reliquary of the True Cross|4|Legendary Artifact||R|Whenever a legendary creature you control dies, draw a card.
Sword of St. Michael|3|Legendary Artifact — Equipment||R|Equipped creature gets +2/+2 and has first strike and protection from Demons.\nEquip {2}
Monstrance|3|Artifact||R|Adoration — Tap an untapped creature you control: You gain 1 life.
Rosary|1|Artifact||U|{1}, {T}: Put a bead counter on Rosary.\nRemove five bead counters from Rosary: You gain 5 life and draw a card.
Thurible|2|Artifact||U|{T}: Add {C}.\nWhenever you cast an enchantment spell, you gain 1 life.
Chalice and Paten|2|Artifact||U|{T}: Add one mana of any color.
Brown Scapular|1|Artifact — Equipment||U|When equipped creature dies, return that card to its owner's hand.\nEquip {2}
Illuminated Gospel|3|Artifact||U|{2}, {T}: Draw a card.
Crosier|2|Artifact — Equipment||C|Equipped creature gets +1/+1 and is a Cleric in addition to its other types.\nEquip {1}
Miraculous Medal|2|Artifact — Equipment||C|Equipped creature gets +0/+2 and has ward {1}.\nEquip {1}
Holy Water Font|1|Artifact||C|{T}, Sacrifice Holy Water Font: Choose one —\n• Destroy target Demon or Spirit.\n• You gain 3 life.

# ---------------- LANDS ----------------
St. Peter's Basilica||Legendary Land||R|{T}: Add {C}.\n{T}: Add one mana of any color. Spend this mana only to cast legendary spells.
Shrine of Lourdes||Land||U|{T}: Add {C}.\n{2}, {T}: You gain 1 life.
University of Paris||Land||U|University of Paris enters the battlefield tapped.\n{T}: Add {W} or {U}.
Roman Catacombs||Land||U|Roman Catacombs enters the battlefield tapped.\n{T}: Add {W} or {B}.
Camino de Santiago||Land||U|Camino de Santiago enters the battlefield tapped.\n{T}: Add {R} or {W}.
Monte Cassino||Land||U|Monte Cassino enters the battlefield tapped.\n{T}: Add {G} or {W}.
Mount Carmel||Land||U|Mount Carmel enters the battlefield tapped.\n{T}: Add {U} or {B}.
La Verna||Land||U|La Verna enters the battlefield tapped.\n{T}: Add {R} or {G}.
Plains||Basic Land — Plains||C|({T}: Add {W}.)
Island||Basic Land — Island||C|({T}: Add {U}.)
Swamp||Basic Land — Swamp||C|({T}: Add {B}.)
Mountain||Basic Land — Mountain||C|({T}: Add {R}.)
Forest||Basic Land — Forest||C|({T}: Add {G}.)

# ---------------- THE TRINITY ----------------
God the Father, Creator|WUBRG|Legendary Enchantment — God||M|Hexproof, indestructible\nLet There Be Light — Lands you control have "{T}: Add one mana of any color."\nAt the beginning of your upkeep, choose one —\n• Create a 1/1 white Human Pilgrim creature token.\n• Draw a card.\n• You gain 3 life.|Pilgrim
Jesus Christ, Son of God|2WW|Legendary Creature — God Human|4/4|M|Lifelink, protection from Demons\nOther creatures you control get +1/+1.\nResurrection — When Jesus Christ, Son of God dies, exile him with three day counters on him. At the beginning of your upkeep, remove a day counter from him. When the last is removed, return him to the battlefield and return all creature cards from your graveyard to your hand.
The Holy Spirit, Paraclete|2WU|Legendary Creature — God Spirit|2/2|M|Flying, hexproof, indestructible\nGifts of the Spirit — Other creatures you control have vigilance and lifelink.
The Most Holy Trinity|WWW|Legendary Enchantment||M|Creatures you control have protection from Demons.\nAs long as you control three Gods, creatures you control get +3/+3.

# ---------------- THE REST OF THE TWELVE ----------------
St. Andrew, the First-Called|1U|Legendary Creature — Human Apostle Martyr|2/2|R|Fisher of Men — When St. Andrew, the First-Called enters the battlefield, search your library for an Apostle card, reveal it, put it into your hand, then shuffle.
St. Thomas, the Doubter|1U|Legendary Creature — Human Apostle Martyr|2/2|R|Unless I See — {1}{U}, {T}: Counter target spell unless its controller reveals their hand.
St. Jude Thaddeus|1W|Legendary Creature — Human Apostle Martyr|2/2|R|Patron of Lost Causes — As long as your life total is 5 or less, creatures you control get +2/+2.
St. Philip the Apostle|1W|Legendary Creature — Human Apostle Martyr|2/2|U|Come and See — When St. Philip the Apostle enters the battlefield, look at the top four cards of your library. You may reveal a legendary creature card from among them and put it into your hand. Put the rest on the bottom in any order.
St. Bartholomew|1G|Legendary Creature — Human Apostle Martyr|2/2|U|Hexproof from black\nWhen St. Bartholomew dies, put two +1/+1 counters on target creature you control.
St. Simon the Zealot|1R|Legendary Creature — Human Apostle Martyr|2/2|U|First strike\nZeal — Whenever St. Simon the Zealot attacks, he gets +2/+0 until end of turn.
St. Matthias, Chosen by Lot|1W|Legendary Creature — Human Apostle Martyr|2/2|U|Whenever another Apostle you control dies, you may return St. Matthias, Chosen by Lot from your graveyard to the battlefield.
St. James the Less|W|Legendary Creature — Human Apostle Martyr|1/2|C|Vigilance\nOther Apostles you control get +0/+1.
Judas Iscariot|1B|Legendary Creature — Human Apostle Rogue|2/2|R|Thirty Pieces of Silver — Sacrifice another creature: Create three Alms tokens.\nAt the beginning of your end step, if you control three or more Alms, sacrifice Judas Iscariot.|Alms

# ---------------- OUR LADY, AND THE OLD COVENANT ----------------
Our Lady of Guadalupe|1GW|Legendary Enchantment — Apparition||R|Creatures you control have protection from Snakes and from Demons.\nWhenever a nontoken creature enters the battlefield under your control, create a 1/1 white Human Pilgrim creature token.|Pilgrim
Our Lady of Sorrows|1WB|Legendary Enchantment||R|Whenever a creature you control dies, put a sorrow counter on Our Lady of Sorrows.\nRemove seven sorrow counters from Our Lady of Sorrows: Return all creature cards from your graveyard to your hand.
Our Lady of Fatima|1WU|Legendary Enchantment — Apparition||R|At the beginning of your upkeep, scry 1.\nWhenever you cast your second spell each turn, you gain 2 life.
St. Anne, Mother of Mary|1W|Legendary Creature — Human|1/3|U|{T}: Add {W}. Spend this mana only to cast legendary creature spells.
Moses, the Lawgiver|2WU|Legendary Creature — Human Prophet|3/4|M|Part the Sea — {3}{U}, {T}: Creatures you control can't be blocked this turn.\nThe Law — Each player can't cast more than two spells each turn.
King David|1RW|Legendary Creature — Human Noble Warrior|3/2|R|Sling — {T}: King David deals 3 damage to target creature with power 4 or greater.\nPsalmist — Whenever you cast an enchantment spell, you gain 1 life.

# ---------------- RESTORED ----------------
St. Polycarp of Smyrna|3W|Legendary Creature — Human Cleric Martyr|2/5|C|When St. Polycarp of Smyrna dies, you gain 4 life.
St. Thomas Becket|2W|Legendary Creature — Human Cleric Martyr|2/3|U|When St. Thomas Becket dies, destroy target artifact or enchantment.
Litany of the Saints|2WW|Sorcery||R|You gain 2 life for each legendary creature you control. Then put a +1/+1 counter on each legendary creature you control.
St. Isidore of Seville|1U|Legendary Creature — Human Cleric Doctor|1/3|U|Etymologies — {T}: Choose a card name, then reveal the top card of your library. If it has that name, put it into your hand.
St. Cyril of Alexandria|3U|Legendary Creature — Human Cleric Doctor|3/3|U|Flash\nWhen St. Cyril of Alexandria enters the battlefield, counter target spell unless its controller pays {2}.
St. Brendan the Navigator|3U|Legendary Creature — Human Monk|3/3|C|Islandwalk\nWhen St. Brendan the Navigator enters the battlefield, scry 1.
St. Benedict Joseph Labre|B|Legendary Creature — Human Pilgrim|0/2|C|Whenever you discard a card, put a +1/+1 counter on St. Benedict Joseph Labre.
St. Pelagia the Penitent|B|Legendary Creature — Human Hermit|1/1|C|When St. Pelagia the Penitent enters the battlefield, you may discard a card. If you do, draw a card.
Capital Vice|1B|Enchantment — Aura||C|Enchant creature\nEnchanted creature gets +2/+0.\nAt the beginning of the upkeep of enchanted creature's controller, that player loses 1 life.
St. Florian|1R|Legendary Creature — Human Soldier Martyr|2/2|C|Prevent all damage that red sources would deal to St. Florian.
St. Vincent Ferrer|3R|Legendary Creature — Human Monk|3/3|U|Whenever you cast an instant or sorcery spell, St. Vincent Ferrer gets +2/+0 and gains first strike until end of turn.
Trumpets of Jericho|2R|Sorcery||U|Destroy all creatures with defender. Creatures can't block this turn.
St. Gall|2G|Legendary Creature — Human Monk Hermit|2/2|U|When St. Gall enters the battlefield, create a 2/2 green Bear creature token named Bear of St. Gall.|Bear of St. Gall
St. Giles|2G|Legendary Creature — Human Hermit|2/3|C|{1}{G}, {T}: Target creature gets +2/+2 until end of turn.
St. Cuthbert of Lindisfarne|2G|Legendary Creature — Human Monk Hermit|2/3|U|Creature tokens you control have hexproof.
Mustard Seed|G|Enchantment — Aura||U|Enchant creature\nAt the beginning of your upkeep, put a +1/+1 counter on enchanted creature.
St. Louis IX, Crusader King|2RW|Legendary Creature — Human Noble Knight|3/4|U|Vigilance\nOther Knights you control get +1/+1.
St. Thomas More|1WB|Legendary Creature — Human Advisor Martyr|2/3|R|Hexproof\nWhen St. Thomas More dies, target opponent loses 3 life.
"""

# name|type|pt|colors|text
TOKENS = r"""
Angel of the Host|Token Creature — Angel|4/4|W|Flying
Pilgrim|Token Creature — Human Pilgrim|1/1|W|
Lamb|Token Creature — Sheep|1/1|W|
Brother Wolf|Token Creature — Wolf|2/2|G|
Songbird|Token Creature — Bird|1/1|G|Flying
Stag of the Vision|Token Creature — Elk|3/3|G|
Faithful Dog|Token Creature — Dog|1/1|G|
Bear of St. Gall|Token Creature — Bear|2/2|G|
Alms|Token Artifact||| {T}, Sacrifice this artifact: Add one mana of any color.
Blessed Bread|Token Artifact|||{2}, {T}, Sacrifice this artifact: You gain 3 life.
"""

import os, urllib.parse
ART = {}
if os.path.exists("art.tsv"):
    for l in open("art.tsv", encoding="utf-8"):
        l = l.rstrip("\n")
        if l and "\t" in l:
            n, f = l.split("\t")[:2]
            if f.strip():
                ART[n.strip()] = f.strip()
def pic(name):
    f = ART.get(name)
    if not f:
        return ""
    u = "https://commons.wikimedia.org/wiki/Special:FilePath/" + urllib.parse.quote(f.replace(" ", "_")) + "?width=600"
    return ' picurl="%s"' % escape(u)
RAR = {"C": "common", "U": "uncommon", "R": "rare", "M": "mythic"}
WUBRG = "WUBRG"

def cmc(cost):
    n = 0
    for m in re.findall(r"\d+|[WUBRGC]", cost):
        n += int(m) if m.isdigit() else 1
    return n

def maintype(t):
    left = t.split("—")[0]
    for k in ("Creature", "Land", "Artifact", "Enchantment", "Instant", "Sorcery"):
        if k in left:
            return k
    raise ValueError(t)

def row(mt):
    return {"Land": 0, "Creature": 2, "Instant": 3, "Sorcery": 3}.get(mt, 1)

def tag(k, v):
    return f"<{k}>{escape(v)}</{k}>"

cards, toks = [], []
for ln in CARDS.strip().splitlines():
    ln = ln.strip()
    if not ln or ln.startswith("#"):
        continue
    p = ln.split("|")
    assert len(p) in (6, 7), ln
    name, cost, typ, pt, rar, text = p[:6]
    rel = p[6].split(";") if len(p) == 7 else []
    cards.append(dict(name=name, cost=cost, type=typ, pt=pt, rar=RAR[rar],
                      text=text.replace("\\n", "\n"), rel=rel))
for ln in TOKENS.strip().splitlines():
    name, typ, pt, col, text = ln.split("|")
    toks.append(dict(name=name, type=typ, pt=pt, col=col, text=text.strip()))

# ---- checks ----
names = [c["name"] for c in cards]
dup = [n for n, k in collections.Counter(names).items() if k > 1]
assert not dup, dup
tn = {t["name"] for t in toks}
for c in cards:
    for r in c["rel"]:
        assert r in tn, (c["name"], r)
    if "Creature" in c["type"]:
        assert re.fullmatch(r"\d+/\d+", c["pt"]), c["name"]
    else:
        assert not c["pt"], c["name"]

out = ['<?xml version="1.0" encoding="UTF-8"?>',
       '<cockatrice_carddatabase version="4">',
       " <sets>", "  <set>", "   " + tag("name", SET), "   " + tag("longname", LONG),
       "   <settype>Custom</settype>", "   <releasedate>2026-11-28</releasedate>",
       "  </set>", " </sets>", " <cards>"]
stats = collections.Counter()
for i, c in enumerate(cards, 1):
    cols = "".join(x for x in WUBRG if x in c["cost"])
    ident = "".join(x for x in WUBRG if x in c["cost"] or "{%s}" % x in c["text"])
    mt = maintype(c["type"])
    key = mt if mt == "Land" else ("Multi" if len(cols) > 1 else (cols or "Artifact"))
    stats[key] += 1
    stats["r:" + c["rar"]] += 1
    out += ["  <card>", "   " + tag("name", c["name"]), "   " + tag("text", c["text"]),
            "   <prop>", "    <layout>normal</layout>", "    <side>front</side>",
            "    " + tag("type", c["type"]), "    " + tag("maintype", mt)]
    if mt != "Land":
        out += ["    " + tag("manacost", c["cost"])]
    out += ["    " + tag("cmc", str(cmc(c["cost"])))]
    if cols:
        out += ["    " + tag("colors", cols)]
    if ident:
        out += ["    " + tag("coloridentity", ident)]
    if c["pt"]:
        out += ["    " + tag("pt", c["pt"])]
    out += ["   </prop>", f'   <set rarity="{c["rar"]}" num="{i}"{pic(c["name"])}>{SET}</set>']
    out += ["   " + tag("related", r) for r in c["rel"]]
    out += [f"   <tablerow>{row(mt)}</tablerow>", "  </card>"]
for t in toks:
    mt = maintype(t["type"])
    out += ["  <card>", "   " + tag("name", t["name"]), "   " + tag("text", t["text"]),
            "   <prop>", "    <layout>token</layout>", "    <side>front</side>",
            "    " + tag("type", t["type"]), "    " + tag("maintype", mt), "    <cmc>0</cmc>"]
    if t["col"]:
        out += ["    " + tag("colors", t["col"]), "    " + tag("coloridentity", t["col"])]
    if t["pt"]:
        out += ["    " + tag("pt", t["pt"])]
    out += ["   </prop>", f'   <set{pic(t["name"])}>{SET}</set>', "   <token>1</token>",
            f"   <tablerow>{row(mt)}</tablerow>", "  </card>"]
out += [" </cards>", "</cockatrice_carddatabase>", ""]

dest = sys.argv[1]
open(dest, "w", encoding="utf-8").write("\n".join(out))
import xml.etree.ElementTree as ET
root = ET.parse(dest).getroot()
print("art", len(ART), "missing", [n for n in [c["name"] for c in cards]+[t["name"] for t in toks] if n not in ART][:200]) if ART else None
open("names.txt","w",encoding="utf-8").write("\n".join([c["name"]+" | "+c["type"] for c in cards]+[t["name"]+" | "+t["type"] for t in toks]))
print("cards", len(cards), "tokens", len(toks), "xml card nodes", len(root.find("cards")))
print(dict(sorted(stats.items())))
