# Certificate System Improvements: Marriage & Baptism

## Current System ✅
- Certificate model with 6 types (baptism, marriage, membership, chrismation, death, other)
- Auto-generated numbers: BAP-2026-0042, MAR-2026-0013
- PDF generation with signatures
- Tracks primary + secondary members, godparents, witnesses, officiant

---

## 🎯 Recommended Improvements

### 1. Marriage Certificates

#### Additional Fields Needed:
```javascript
// Add to Certificate model
marriageDetails: {
  // Bride & Groom details (instead of just primaryMember/secondaryMember)
  groomName:       String,  // From primaryMember
  groomFatherName: String,
  groomMotherName: String,
  groomBirthPlace: String,
  groomOccupation: String,
  
  brideName:       String,  // From secondaryMember
  brideFatherName: String,
  brideMotherName: String,
  brideBirthPlace: String,
  brideOccupation: String,
  
  // Marriage specific
  marriagePlace:   String,  // Where ceremony took place
  bestMan:         String,
  maidOfHonor:     String,
  witnesses:       [String], // Already exists
  
  // Legal
  civilMarriageDate:     Date,  // If different from church ceremony
  civilMarriageCertNo:   String,
  civilMarriageLocation: String
},

// Validation
marriageValidation: {
  groomBaptismCert:  String, // Certificate number
  brideBaptismCert:  String,
  groomAgeVerified:  Boolean,
  brideAgeVerified:  Boolean,
  bannsPublished:    Date,   // Date banns were announced
  bannsLocation:     String  // Which church
}
```

#### Marriage Certificate PDF Template:
```
╔═══════════════════════════════════════════════╗
║   ST. MICHAEL ERITREAN ORTHODOX TEWAHDO      ║
║              CHURCH                           ║
║                                               ║
║      CERTIFICATE OF HOLY MATRIMONY           ║
║                                               ║
║   Certificate No: MAR-2026-0013              ║
╚═══════════════════════════════════════════════╝

This is to certify that

        [GROOM FULL NAME]
Son of [Father] and [Mother]
Born in [Place] on [Date]

                    and

        [BRIDE FULL NAME]
Daughter of [Father] and [Mother]
Born in [Place] on [Date]

Were united in Holy Matrimony
According to the rites and traditions of the
Ethiopian Orthodox Tewahdo Church

On [Date] at [Place]

Officiated by: [Priest Name]
Best Man: [Name]
Maid of Honor: [Name]
Witnesses: [Name 1], [Name 2]

Civil Registration: [Certificate No] dated [Date]

___________________________     ___________________________
Priest Signature                Church Official Signature
[Name], [Title]                 [Name], [Title]

Issued: [Date]  |  MAR-2026-0013
```

---

### 2. Baptism Certificates

#### Additional Fields Needed:
```javascript
// Add to Certificate model
baptismDetails: {
  // Child info (from primaryMember)
  childName:       String,
  childDOB:        Date,
  childBirthPlace: String,
  childGender:     { type: String, enum: ['male', 'female'] },
  
  // Parents
  fatherName:      String,
  fatherBaptized:  Boolean,
  motherName:      String,
  motherBaptized:  Boolean,
  parentsMarried:  Boolean,
  
  // Godparents (already have godparents field, enhance it)
  godfather:       {
    name:     String,
    phone:    String,
    memberId: { type: mongoose.Schema.Types.ObjectId, ref: 'Member' }
  },
  godmother:       {
    name:     String,
    phone:    String,
    memberId: { type: mongoose.Schema.Types.ObjectId, ref: 'Member' }
  },
  
  // Baptism specifics
  baptismName:     String,  // Christian name given at baptism (may differ from legal name)
  baptismPlace:    String,  // Church location
  baptismMethod:   { type: String, enum: ['immersion', 'pouring', 'infant', 'adult'] },
  
  // For adults
  catechismDate:   Date,    // Date completed catechism
  confessorPriest: String   // Priest who prepared them
}
```

#### Baptism Certificate PDF Template:
```
╔═══════════════════════════════════════════════╗
║   ST. MICHAEL ERITREAN ORTHODOX TEWAHDO      ║
║              CHURCH                           ║
║                                               ║
║        CERTIFICATE OF HOLY BAPTISM           ║
║                                               ║
║   Certificate No: BAP-2026-0042              ║
╚═══════════════════════════════════════════════╝

This is to certify that

            [CHILD FULL NAME]
Born on [Date] in [Place]

Child of [Father Name] and [Mother Name]

Was received into the Holy Orthodox Church
Through the Sacrament of Holy Baptism

Christian Name: [Baptism Name]

On [Date] at [Church Location]

Officiated by: [Priest Name]

Godparents:
  Godfather: [Name]
  Godmother: [Name]

Witnesses: [Name 1], [Name 2]

"Go therefore and make disciples of all nations,
baptizing them in the name of the Father and of
the Son and of the Holy Spirit" - Matthew 28:19

___________________________     ___________________________
Priest Signature                Church Secretary Signature
[Name], [Title]                 [Name], [Title]

Issued: [Date]  |  BAP-2026-0042
```

---

### 3. Enhanced Workflow

#### Marriage Certificate Process:
```
1. Couple requests marriage certificate
   └─> Verify both are baptized members (check baptism certs)
   └─> Verify age requirements (18+)
   └─> Verify civil marriage (if required by law)
   
2. Create draft certificate
   └─> Enter couple details, parents, witnesses
   └─> Attach supporting documents (baptism certs, ID, civil cert)
   
3. Publish banns (3 Sundays)
   └─> Record dates announced
   
4. Ceremony date
   └─> Priest signs after ceremony
   └─> Best man & maid of honor sign as witnesses
   
5. Issue certificate
   └─> Generate PDF with all signatures
   └─> Mark as 'issued'
   └─> Email to couple
   └─> Register in church records
```

#### Baptism Certificate Process:
```
1. Parents request baptism
   └─> Verify parents are members (or at least one)
   └─> Verify godparents are baptized Orthodox Christians
   
2. Catechism (for adults)
   └─> Record completion date
   └─> Assign confessor priest
   
3. Schedule baptism date
   └─> Create draft certificate
   
4. Ceremony day
   └─> Record baptism name (if different from legal name)
   └─> Priest signs
   └─> Godparents sign as witnesses
   
5. Issue certificate
   └─> Generate PDF
   └─> Give physical copy to parents
   └─> Give copy to godparents
   └─> Update member record with baptism date
```

---

### 4. Database Schema Updates

#### Updated Certificate Model:
```javascript
const CertificateSchema = new mongoose.Schema({
  // ... existing fields ...
  
  // Type-specific details (only one will be populated)
  marriageDetails: {
    groom: {
      fullName:    String,
      fatherName:  String,
      motherName:  String,
      birthDate:   Date,
      birthPlace:  String,
      occupation:  String,
      baptismCert: String
    },
    bride: {
      fullName:    String,
      fatherName:  String,
      motherName:  String,
      birthDate:   Date,
      birthPlace:  String,
      occupation:  String,
      baptismCert: String
    },
    ceremony: {
      place:        String,
      bestMan:      String,
      maidOfHonor:  String,
      bannsPublished: [Date] // Array of 3 dates
    },
    civil: {
      date:         Date,
      certNumber:   String,
      location:     String
    }
  },
  
  baptismDetails: {
    child: {
      fullName:    String,
      baptismName: String, // Christian name
      dob:         Date,
      birthPlace:  String,
      gender:      String
    },
    parents: {
      fatherName:     String,
      fatherBaptized: Boolean,
      motherName:     String,
      motherBaptized: Boolean,
      married:        Boolean
    },
    godparents: {
      godfather: {
        name:     String,
        phone:    String,
        memberId: { type: mongoose.Schema.Types.ObjectId, ref: 'Member' }
      },
      godmother: {
        name:     String,
        phone:    String,
        memberId: { type: mongoose.Schema.Types.ObjectId, ref: 'Member' }
      }
    },
    catechism: {
      completed:      Date,
      confessorName:  String
    }
  }
});
```

---

### 5. Frontend Form Design

#### Marriage Certificate Form (Multi-Step):
```
Step 1: Couple Information
- Groom details (from member search)
- Bride details (from member search)
- Parents of both

Step 2: Ceremony Details
- Date & location
- Officiant (priest)
- Best man & maid of honor
- Witnesses

Step 3: Legal/Civil Information
- Civil marriage certificate (if applicable)
- Baptism certificates for both

Step 4: Review & Create
- Preview all information
- Generate draft certificate
```

#### Baptism Certificate Form:
```
Step 1: Child Information
- Child name (legal)
- Christian name (baptism name)
- DOB, gender, birthplace

Step 2: Parents Information
- Father & mother names
- Baptism status
- Marriage status

Step 3: Godparents
- Godfather (search members or enter manually)
- Godmother (search members or enter manually)

Step 4: Ceremony Details
- Date, location, officiant
- Witnesses

Step 5: Review & Create
```

---

### 6. Validation Rules

#### Marriage Certificate Validation:
- ✅ Both must be baptized Orthodox Christians
- ✅ Minimum age: 18 years
- ✅ Banns must be published 3 times (track dates)
- ✅ Civil marriage certificate (if required by law)
- ✅ At least 2 witnesses
- ✅ Officiant must be ordained priest

#### Baptism Certificate Validation:
- ✅ At least one parent must be Orthodox Christian
- ✅ Godparents must be baptized Orthodox Christians
- ✅ Godparents must be at least 16 years old
- ✅ Adult baptisms require completed catechism
- ✅ At least 1 witness (in addition to godparents)

---

### 7. Reporting & Statistics

Track and report:
- Total baptisms per year (by age group: infant, child, adult)
- Total marriages per year
- Average age at marriage
- Godparent participation (who are active godparents)
- Certificate issuance trends
- Outstanding draft certificates

---

### 8. Integration Points

#### Link to Member Records:
```javascript
// When baptism certificate is issued:
- Update member.baptismDate
- Update member.baptismCertificateNumber
- Add to member.certificates[]

// When marriage certificate is issued:
- Update both members' maritalStatus = 'married'
- Link spouse: member.spouseId = otherMember._id
- Update member.marriageDate
- Add to both members' certificates[]
```

#### Link to Transactions:
```javascript
// Certificate fees
- Create transaction when certificate is issued
- Link: certificate.feeTransactionId -> transaction._id
- Track payment status
```

---

## 🚀 Implementation Priority

### Phase 1 (Essential):
1. Add marriageDetails and baptismDetails to Certificate model
2. Update PDF templates for marriage & baptism
3. Create multi-step forms for both certificate types
4. Add validation logic

### Phase 2 (Enhanced):
1. Add banns publication tracking (marriage)
2. Add catechism completion tracking (baptism)
3. Digital signature workflow
4. Email delivery of certificates

### Phase 3 (Advanced):
1. Certificate verification via QR code
2. Online certificate request form (public website)
3. Mobile-friendly certificate viewer
4. Certificate reprint requests

---

## 📝 Next Steps

Would you like me to:
1. **Update the Certificate model** with marriageDetails and baptismDetails?
2. **Create enhanced PDF templates** for marriage & baptism?
3. **Build the multi-step forms** for certificate creation?
4. **Add validation logic** for both certificate types?

Let me know which part you'd like to tackle first!
