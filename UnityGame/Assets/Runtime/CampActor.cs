using UnityEngine;
using static NewTrack.UnityPrototype.CampLayout;

namespace NewTrack.UnityPrototype
{
    internal sealed class CampActor
    {
        public readonly Transform Root;
        public readonly CharacterController Controller;
        public readonly string Name;
        private readonly Transform model, leftLeg, rightLeg, leftArm, rightArm, face;
        private float stride;

        public CampActor(CampLayout layout, string name, Vector3 position, string jacketColor, string trimColor, string skinColor, bool hero = false)
        {
            Name = name;
            Root = new GameObject(name).transform;
            Root.position = position;
            Root.gameObject.layer = 2; // The camera and sight rays ignore characters.
            Controller = Root.gameObject.AddComponent<CharacterController>();
            Controller.center = Point(0f, 0.88f, 0f);
            Controller.height = 1.76f;
            Controller.radius = 0.36f;
            Controller.stepOffset = 0.25f;
            Controller.minMoveDistance = 0f;
            model = Pivot("Модель", Root, Vector3.zero);

            var jacket = layout.Paint(name + " — форма", jacketColor);
            var trim = layout.Paint(name + " — отличия", trimColor);
            var skin = layout.Paint(name + " — лицо и руки", skinColor);
            var trousers = layout.Paint(name + " — брюки", "#525647");
            var boots = layout.Paint(name + " — обувь", "#3B3830");
            var shadow = layout.Paint(name + " — глаза и ремни", "#473B34");
            var hair = layout.Paint(name + " — волосы", hero ? "#644831" : "#6F5550");

            Part("Куртка", PrimitiveType.Cube, model, Point(0f, 1.13f, 0f), Point(0.61f, 0.56f, 0.39f), jacket);
            Part("Ремень", PrimitiveType.Cube, model, Point(0f, 0.92f, 0f), Point(0.63f, 0.09f, 0.42f), boots);
            Part("Пряжка", PrimitiveType.Cube, model, Point(0f, 0.92f, 0.22f), Point(0.14f, 0.09f, 0.035f), trim);
            Part("Нагрудный знак", PrimitiveType.Cube, model, Point(0.17f, 1.26f, 0.205f), Point(0.16f, 0.08f, 0.028f), trim);
            if (hero)
            {
                Part("Заплечная сумка", PrimitiveType.Cube, model, Point(0f, 1.16f, -0.27f), Point(0.45f, 0.44f, 0.22f), trim);
                Part("Клапан сумки", PrimitiveType.Cube, model, Point(0f, 1.29f, -0.39f), Point(0.43f, 0.16f, 0.05f), jacket);
            }

            face = Pivot("Лицо", model, Point(0f, 1.53f, 0f));
            Part("Голова", PrimitiveType.Sphere, face, Point(0f, 0.01f, 0f), Point(0.41f, 0.43f, 0.39f), skin);
            Part("Волосы", PrimitiveType.Sphere, face, Point(0f, 0.14f, -0.027f), Point(0.42f, 0.23f, 0.37f), hair);
            Part(hero ? "Кепка Ильи" : "Головной убор", PrimitiveType.Cube, face, Point(0f, 0.22f, 0.01f), Point(0.44f, 0.12f, 0.39f), jacket);
            Part("Козырёк", PrimitiveType.Cube, face, Point(0f, 0.18f, 0.15f), Point(0.39f, 0.045f, 0.22f), trim);
            foreach (float side in new[] { -1f, 1f })
                Part("Глаз", PrimitiveType.Sphere, face, Point(side * 0.091f, 0.04f, 0.17f), Point(0.037f, 0.038f, 0.028f), shadow);

            leftLeg = Leg(-1f);
            rightLeg = Leg(1f);
            leftArm = Arm(-1f);
            rightArm = Arm(1f);

            Transform Leg(float side)
            {
                Transform joint = Pivot("Бедро", model, Point(side * 0.175f, 0.83f, 0f));
                Part("Штанина", PrimitiveType.Cube, joint, Point(0f, -0.31f, 0f), Point(0.25f, 0.60f, 0.27f), trousers);
                Part("Ботинок", PrimitiveType.Cube, joint, Point(0f, -0.73f, 0.06f), Point(0.25f, 0.20f, 0.37f), boots);
                return joint;
            }

            Transform Arm(float side)
            {
                Transform joint = Pivot("Плечо", model, Point(side * 0.36f, 1.38f, 0f));
                Part("Рукав", PrimitiveType.Capsule, joint, Point(0f, -0.20f, 0f), Point(0.20f, 0.20f, 0.22f), jacket);
                Part("Нашивка", PrimitiveType.Cube, joint, Point(side * 0.105f, -0.09f, 0f), Point(0.02f, 0.12f, 0.16f), trim);
                Part("Кисть", PrimitiveType.Sphere, joint, Point(0f, -0.43f, 0f), Point(0.16f, 0.19f, 0.16f), skin);
                return joint;
            }

            void Part(string partName, PrimitiveType type, Transform parent, Vector3 offset, Vector3 scale, Material paint)
            {
                layout.Shape(partName, type, offset, scale, paint, false, parent);
            }
        }

        private static Transform Pivot(string name, Transform parent, Vector3 offset)
        {
            var child = new GameObject(name).transform;
            child.SetParent(parent, false);
            child.localPosition = offset;
            return child;
        }

        public void Face(Vector3 direction, float rate, float seconds)
        {
            direction.y = 0f;
            if (direction.sqrMagnitude < 0.0001f) return;
            Root.rotation = Quaternion.RotateTowards(Root.rotation, Quaternion.LookRotation(direction), rate * seconds);
        }

        public void Pose(float seconds, float speed, bool sprint = false, float swing = 0f, float hurt = 0f, bool windup = false)
        {
            float blend = Mathf.Clamp01(speed / 2.6f);
            stride += seconds * (sprint ? 14f : 9f);
            float step = Mathf.Sin(stride) * blend * (sprint ? 43f : 29f);
            model.localPosition = Point(0f, Mathf.Abs(Mathf.Cos(stride)) * blend * 0.065f, 0f);
            model.localRotation = Quaternion.Euler(hurt > 0f ? -12f : sprint ? 10f : 0f, 0f, hurt > 0f ? -14f : 0f);
            leftLeg.localRotation = Quaternion.Euler(step, 0f, 0f);
            rightLeg.localRotation = Quaternion.Euler(-step, 0f, 0f);
            leftArm.localRotation = Quaternion.Euler(windup ? -66f : -step * 0.72f, 0f, 0f);
            rightArm.localRotation = Quaternion.Euler(swing > 0f ? -97f : step * 0.72f, 0f, 0f);
            face.localRotation = Quaternion.Euler(hurt > 0f ? -8f : 0f, 0f, 0f);
        }
    }
}
