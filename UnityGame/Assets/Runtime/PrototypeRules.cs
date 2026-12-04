namespace NewTrack.UnityPrototype
{
    public enum Duty { Available, InProgress, Done }
    public enum Cleaning { Offered, Accepted, Required, Done, Cancelled }
    public enum Bout { Available, Offered, Active, Won, Lost }
    public enum PermitResult { DutyPending, Granted, AlreadyGranted }

    public sealed class PrototypeRules
    {
        public Duty DutyStatus { get; private set; }
        public Cleaning CleaningStatus { get; private set; }
        public Bout BoutStatus { get; private set; }
        public bool HasPermit { get; private set; }
        public int Respect { get; private set; }

        public bool TakeDuty()
        {
            if (DutyStatus != Duty.Available) return false;
            DutyStatus = Duty.InProgress;
            return true;
        }

        public bool FinishDuty()
        {
            if (DutyStatus != Duty.InProgress) return false;
            DutyStatus = Duty.Done;
            return true;
        }

        public PermitResult RequestPermit()
        {
            if (HasPermit) return PermitResult.AlreadyGranted;
            if (DutyStatus != Duty.Done) return PermitResult.DutyPending;
            HasPermit = true;
            return PermitResult.Granted;
        }

        public bool OfferBout()
        {
            if (BoutStatus != Bout.Available || CleaningStatus != Cleaning.Offered) return false;
            BoutStatus = Bout.Offered;
            return true;
        }

        public bool StartBout()
        {
            if (BoutStatus != Bout.Offered || CleaningStatus != Cleaning.Offered) return false;
            BoutStatus = Bout.Active;
            return true;
        }

        public bool AcceptCleaning()
        {
            if (BoutStatus != Bout.Offered || CleaningStatus != Cleaning.Offered) return false;
            CleaningStatus = Cleaning.Accepted;
            return true;
        }

        public bool EndBout(bool won)
        {
            if (BoutStatus != Bout.Active) return false;
            BoutStatus = won ? Bout.Won : Bout.Lost;
            CleaningStatus = won ? Cleaning.Cancelled : Cleaning.Required;
            if (won) Respect++;
            return true;
        }

        public bool FinishCleaning()
        {
            if (CleaningStatus != Cleaning.Accepted && CleaningStatus != Cleaning.Required) return false;
            CleaningStatus = Cleaning.Done;
            return true;
        }
    }

    public sealed class BoutTiming
    {
        public const int StartingMarks = 3;
        public int HeroMarks { get; private set; } = StartingMarks;
        public int RivalMarks { get; private set; } = StartingMarks;
        public float Windup { get; private set; }
        public float HeroFlash { get; private set; }
        public float RivalFlash { get; private set; }
        public float HeroSwing { get; private set; }
        public bool Finished => HeroMarks == 0 || RivalMarks == 0;
        public bool HeroWon => RivalMarks == 0;

        private float heroCooldown;
        private float rivalCooldown = 0.45f;

        public void Step(float seconds, float distance, bool facingRival, bool swing)
        {
            if (Finished || seconds <= 0f) return;
            heroCooldown = System.Math.Max(0f, heroCooldown - seconds);
            rivalCooldown = System.Math.Max(0f, rivalCooldown - seconds);
            HeroFlash = System.Math.Max(0f, HeroFlash - seconds);
            RivalFlash = System.Math.Max(0f, RivalFlash - seconds);
            HeroSwing = System.Math.Max(0f, HeroSwing - seconds);
            if (swing && heroCooldown == 0f)
            {
                heroCooldown = 0.46f;
                HeroSwing = 0.2f;
                if (facingRival && distance <= 1.9f)
                {
                    RivalMarks--;
                    RivalFlash = 0.28f;
                    rivalCooldown = System.Math.Max(rivalCooldown, 0.47f);
                    Windup = 0f;
                    if (Finished) return;
                }
            }

            if (Windup > 0f)
            {
                Windup = System.Math.Max(0f, Windup - seconds);
                if (Windup == 0f)
                {
                    rivalCooldown = 0.65f;
                    if (distance <= 1.42f)
                    {
                        HeroMarks--;
                        HeroFlash = 0.35f;
                    }
                }
            }
            else if (rivalCooldown == 0f && distance <= 1.38f)
            {
                Windup = 0.32f;
            }
        }
    }
}
