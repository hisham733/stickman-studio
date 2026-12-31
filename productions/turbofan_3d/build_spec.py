"""Native 16-shot film. No imported plates or existing master required."""
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1]))
from templates.educational.build_spec import Shot, build_spec, write_spec

cards=[
 ('TURBOFAN','داخل المحرك النفاث','كيف تتسارع طائرة تزن مئات الأطنان؟','لنبدأ من مدخل المحرك'),
 ('FAN','المروحة الأمامية','تدور الشفرات حول محور واحد','وتدفع الهواء إلى الخلف'),
 ('BYPASS','مساران للهواء','يمرّ معظم الهواء حول قلب المحرك','ويولّد معظم الدفع في هذا التصميم'),
 ('CORE','إلى قلب المحرك','نتبع الهواء الذي يدخل القلب','اللقطة بالحركة البطيئة'),
 ('COMPRESSOR','الضاغط','صفّ يدور ويمنح الهواء طاقة','وصفّ ثابت يبطئه ويوجّه مساره'),
 ('PRESSURE','على مراحل','يضيق مجرى الهواء مع ازدياد كثافته','ويرتفع ضغطه ودرجة حرارته'),
 ('INJECTION','غرفة الاحتراق','ترشّ الحاقنات الوقود كرذاذ دقيق','فيختلط بالهواء المضغوط'),
 ('COMBUSTION','اللهب المستمر','تبدأ عملية الاحتراق بشرارة','ويستمر اللهب مع تدفّق الوقود والهواء'),
 ('TURBINE','التوربين','تخرج الغازات الساخنة من غرفة الاحتراق','وتتمدّد عبر مراحل التوربين'),
 ('ROTATION','من الحرارة إلى الحركة','تدفع الغازات شفرات التوربين','فيدور العمود المتصل بها'),
 ('SHAFTS','كيف تصل الحركة؟','يمتدّ عمودان على طول المحرك','يدور أحدهما داخل الآخر'),
 ('TWO SPOOLS','سرعتان مختلفتان','الأزرق ينقل الحركة إلى المروحة','والذهبي إلى ضاغط الضغط العالي'),
 ('NOZZLE','فوّهة العادم','تتحوّل طاقة الضغط إلى سرعة','فتندفع الغازات إلى الخلف'),
 ('THRUST','دفع المسار الخارجي','يمرّ الهواء البارد حول القلب','ويضيف دفعه إلى دفع العادم'),
 ('ACTION  /  REACTION','كيف تتقدّم الطائرة؟','يدفع المحرك الهواء إلى الخلف','فيدفع الهواء الطائرة إلى الأمام'),
 ('LIFT','لحظة الإقلاع','مع التسارع يزداد الرفع على الجناحين','وتغادر الطائرة المدرج')]


def make():
    shots = [
        Shot(label.lower().replace("  /  ", "-").replace(" ", "-"), 225, heading, first, second, label, "",
             (0, 15, 112, 208) if label == "LIFT" else
             (15, 20, 112, 208) if label == "CORE" else (15, 112, 208),
             "Continuous camera or section view")
        for label, heading, first, second in cards
    ]
    production, manifest = build_spec(
        HERE.name, "داخل المحرك النفاث", "turbofan-engine", shots,
        seconds=120, language="ar", caption_words=0, renderer="hybrid",
    )
    # Stage 6 requires a non-empty character registry. No shot references this
    # placeholder, so it never appears in the artwork or affects shot identities.
    production["characters"] = {
        "guide": {
            "libraryId": "hero",
            "name": "Guide",
            "headShape": "round",
            "scale": 1,
            "defaultPose": "stand",
            "defaultExpression": "curious",
            "defaultMotion": "idle",
        }
    }
    for i, (shot, (label, heading, first, second)) in enumerate(zip(production["shots"], cards)):
        shot["params"].update(variant="cinematic-3d", start=i * 225, heading=heading,
                              first=first, second=second, label=f"{i+1:02}  /  {label}")
    return production, manifest


if __name__ == "__main__":
    write_spec(HERE, *make())
